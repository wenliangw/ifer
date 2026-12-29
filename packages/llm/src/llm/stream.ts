import { LLM_CODE } from '../codes/codes.ts'
import type { LLMChunk, LLMErrorChunk, LLMFinishReason, LLMUsage } from '../types/chunk.ts'
import type { LLMCode } from '../types/codes.ts'
import type { ModelResolution } from '../types/config.ts'
import type { LLMRequest, LLMStreamOptions } from '../types/request.ts'
import type { ToolCall, ToolCallDraft } from '../types/tool.ts'
import { recordOf } from './guards.ts'
import { endpointOf, requestBodyOf } from './request.ts'
import { readSse } from './sse.ts'

const DEFAULT_TIMEOUT_MS = 60_000
const ERROR_BODY_LIMIT = 500

function errorChunk(code: LLMCode, reason?: string): LLMErrorChunk {
  if (reason === undefined) {
    return { type: 'error', code, logType: 'error' }
  }
  return { type: 'error', code, logType: 'error', reason }
}

function messageOf(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

function interruptedCode(
  external: AbortSignal | undefined,
  timedOut: boolean,
): LLMCode | undefined {
  if (external?.aborted === true) {
    return LLM_CODE.ABORTED
  }
  if (timedOut) {
    return LLM_CODE.TIMEOUT
  }
  return undefined
}

function interruptedReason(code: LLMCode, timeoutMs: number): string {
  if (code === LLM_CODE.TIMEOUT) {
    return `request timed out after ${timeoutMs}ms`
  }
  return 'request was aborted'
}

function bodyReason(text: string): string {
  const trimmed = text.trim()
  if (trimmed.length <= ERROR_BODY_LIMIT) {
    return trimmed
  }
  return `${trimmed.slice(0, ERROR_BODY_LIMIT)}...`
}

function finishReasonOf(value: unknown): LLMFinishReason | undefined {
  if (value === 'stop') {
    return 'stop'
  }
  if (value === 'tool_calls') {
    return 'tool-calls'
  }
  if (value === 'length') {
    return 'length'
  }
  if (value === 'content_filter') {
    return 'content-filter'
  }
  if (typeof value === 'string' && value !== '') {
    return 'other'
  }
  return undefined
}

function reasoningDeltaOf(delta: Record<string, unknown>): string | undefined {
  const reasoningContent = delta['reasoning_content']
  if (typeof reasoningContent === 'string' && reasoningContent !== '') {
    return reasoningContent
  }
  const reasoning = delta['reasoning']
  if (typeof reasoning === 'string' && reasoning !== '') {
    return reasoning
  }
  return undefined
}

function collectToolCallDeltas(value: unknown, drafts: Map<number, ToolCallDraft>): void {
  if (!Array.isArray(value)) {
    return
  }
  for (const raw of value) {
    const item = recordOf(raw)
    if (item === undefined) {
      continue
    }
    const rawIndex = item['index']
    const index = typeof rawIndex === 'number' ? rawIndex : 0
    const draft = drafts.get(index) ?? { id: '', name: '', arguments: '' }
    const id = item['id']
    if (typeof id === 'string' && id !== '') {
      draft.id = id
    }
    const fn = recordOf(item['function'])
    if (fn !== undefined) {
      const name = fn['name']
      if (typeof name === 'string' && name !== '') {
        draft.name += name
      }
      const args = fn['arguments']
      if (typeof args === 'string') {
        draft.arguments += args
      }
    }
    drafts.set(index, draft)
  }
}

function assembledToolCalls(drafts: Map<number, ToolCallDraft>): ToolCall[] | undefined {
  const calls: ToolCall[] = []
  const entries = [...drafts.entries()].sort(([left], [right]) => left - right)
  for (const [, draft] of entries) {
    if (draft.id === '' || draft.name === '') {
      return undefined
    }
    calls.push({ id: draft.id, name: draft.name, arguments: draft.arguments })
  }
  return calls
}

/**
 * Streams one OpenAI-compatible chat completion, normalizing chunks and assembling tool
 * call deltas before they are emitted.
 */
export async function* streamChat(
  resolution: ModelResolution,
  request: LLMRequest,
  options: LLMStreamOptions = {},
): AsyncGenerator<LLMChunk, void, void> {
  if (!resolution.ok) {
    yield errorChunk(LLM_CODE.INVALID_CONFIG, resolution.reason)
    return
  }
  const model = resolution.model
  const controller = new AbortController()
  let timedOut = false
  const timeoutMs = model.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const external = options.signal
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onAbort = (): void => {
    controller.abort()
  }
  if (external !== undefined) {
    if (external.aborted) {
      controller.abort()
    } else {
      external.addEventListener('abort', onAbort, { once: true })
    }
  }
  try {
    let response: Response
    try {
      response = await fetch(endpointOf(model.baseUrl), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${model.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify(requestBodyOf(model, request)),
        signal: controller.signal,
      })
    } catch (error) {
      const interrupted = interruptedCode(external, timedOut)
      if (interrupted !== undefined) {
        yield errorChunk(interrupted, interruptedReason(interrupted, timeoutMs))
        return
      }
      yield errorChunk(LLM_CODE.REQUEST_FAILED, messageOf(error))
      return
    }
    if (!response.ok) {
      let detail = ''
      try {
        detail = await response.text()
      } catch {
        detail = ''
      }
      const summarized = bodyReason(detail)
      const reason = summarized === '' ? `HTTP ${response.status}` : `HTTP ${response.status}: ${summarized}`
      yield errorChunk(LLM_CODE.HTTP_ERROR, reason)
      return
    }
    if (response.body === null) {
      yield errorChunk(LLM_CODE.STREAM_INVALID, 'response has no body')
      return
    }
    const drafts = new Map<number, ToolCallDraft>()
    let finishReason: LLMFinishReason | undefined
    let usage: LLMUsage | undefined
    try {
      for await (const data of readSse(response.body)) {
        if (data === '[DONE]') {
          break
        }
        let payload: unknown
        try {
          payload = JSON.parse(data)
        } catch (error) {
          yield errorChunk(LLM_CODE.STREAM_INVALID, messageOf(error))
          return
        }
        const chunk = recordOf(payload)
        if (chunk === undefined) {
          yield errorChunk(LLM_CODE.STREAM_INVALID, 'SSE data is not an object')
          return
        }
        const providerError = recordOf(chunk['error'])
        if (providerError !== undefined) {
          const providerMessage = providerError['message']
          yield errorChunk(
            LLM_CODE.PROVIDER_ERROR,
            typeof providerMessage === 'string' ? providerMessage : undefined,
          )
          return
        }
        const usagePayload = recordOf(chunk['usage'])
        if (usagePayload !== undefined) {
          const inputTokens = usagePayload['prompt_tokens']
          const outputTokens = usagePayload['completion_tokens']
          if (typeof inputTokens === 'number' && typeof outputTokens === 'number') {
            usage = { inputTokens, outputTokens }
          }
        }
        const choices = chunk['choices']
        if (!Array.isArray(choices)) {
          continue
        }
        const choice = recordOf(choices[0])
        if (choice === undefined) {
          continue
        }
        const finish = finishReasonOf(choice['finish_reason'])
        if (finish !== undefined) {
          finishReason = finish
        }
        const delta = recordOf(choice['delta'])
        if (delta === undefined) {
          continue
        }
        const reasoning = reasoningDeltaOf(delta)
        if (reasoning !== undefined) {
          yield { type: 'reasoning', delta: reasoning }
        }
        const content = delta['content']
        if (typeof content === 'string' && content !== '') {
          yield { type: 'text', delta: content }
        }
        collectToolCallDeltas(delta['tool_calls'], drafts)
      }
    } catch (error) {
      const interrupted = interruptedCode(external, timedOut)
      if (interrupted !== undefined) {
        yield errorChunk(interrupted, interruptedReason(interrupted, timeoutMs))
        return
      }
      yield errorChunk(LLM_CODE.REQUEST_FAILED, messageOf(error))
      return
    }
    const toolCalls = assembledToolCalls(drafts)
    if (toolCalls === undefined) {
      yield errorChunk(LLM_CODE.STREAM_INVALID, 'tool call is missing an id or name')
      return
    }
    for (const call of toolCalls) {
      yield { type: 'tool-call', call }
    }
    if (usage !== undefined) {
      yield { type: 'usage', inputTokens: usage.inputTokens, outputTokens: usage.outputTokens }
    }
    yield { type: 'finish', reason: finishReason ?? 'other' }
  } finally {
    clearTimeout(timer)
    if (external !== undefined) {
      external.removeEventListener('abort', onAbort)
    }
    controller.abort()
  }
}
