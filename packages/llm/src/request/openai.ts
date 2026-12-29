import { LLM_CODE } from '../constants/index.ts'
import { OPENAI_CHAT_PATH, OPENAI_STREAM_DONE } from '../constants/index.ts'
import type { LLMChunk, LLMFinishReason, LLMUsage } from '../types/index.ts'
import type { LLMModelConfig } from '../types/index.ts'
import type { LLMMessage } from '../types/index.ts'
import type { LLMHttpRequest, LLMRequest } from '../types/index.ts'
import type { ToolCall, ToolCallDraft } from '../types/index.ts'
import { buildErrorChunk, messageOf } from '../utils/index.ts'
import { recordOf } from '../utils/index.ts'
import { assembleToolCalls } from '../tool-calls/index.ts'

function buildToolCallBody(call: ToolCall): Record<string, unknown> {
  return {
    id: call.id,
    type: 'function',
    function: { name: call.name, arguments: call.arguments },
  }
}

function buildMessageBody(message: LLMMessage): Record<string, unknown> {
  if (message.role === 'assistant') {
    const body: Record<string, unknown> = { role: 'assistant' }
    if (message.content !== undefined) {
      body['content'] = message.content
    }
    if (message.toolCalls !== undefined && message.toolCalls.length > 0) {
      body['tool_calls'] = message.toolCalls.map(buildToolCallBody)
    }
    return body
  }
  if (message.role === 'tool') {
    return { role: 'tool', tool_call_id: message.toolCallId, content: message.content }
  }
  return { role: message.role, content: message.content }
}

function requestBodyOf(
  model: LLMModelConfig,
  request: LLMRequest,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: model.model,
    messages: request.messages.map(buildMessageBody),
    stream: true,
  }
  if (request.tools !== undefined && request.tools.length > 0) {
    body['tools'] = request.tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    }))
  }
  if (model.maxOutputTokens !== undefined) {
    body['max_tokens'] = model.maxOutputTokens
  }
  return body
}

/** Builds the OpenAI-compatible chat-completions request. */
export function openAIRequestOf(
  model: LLMModelConfig,
  request: LLMRequest,
): LLMHttpRequest {
  return {
    url: `${model.baseUrl.replace(/\/+$/, '')}${OPENAI_CHAT_PATH}`,
    headers: {
      Authorization: `Bearer ${model.apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: requestBodyOf(model, request),
  }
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

/** Normalizes an OpenAI-compatible SSE stream into LLM chunks. */
export async function* openAIChunksOf(
  events: AsyncIterable<string>,
): AsyncGenerator<LLMChunk, void, void> {
  const drafts = new Map<number, ToolCallDraft>()
  let finishReason: LLMFinishReason | undefined
  let usage: LLMUsage | undefined
  for await (const data of events) {
    if (data === OPENAI_STREAM_DONE) {
      break
    }
    let payload: unknown
    try {
      payload = JSON.parse(data)
    } catch (error) {
      yield buildErrorChunk(LLM_CODE.STREAM_INVALID, messageOf(error))
      return
    }
    const chunk = recordOf(payload)
    if (chunk === undefined) {
      yield buildErrorChunk(LLM_CODE.STREAM_INVALID, 'SSE data is not an object')
      return
    }
    const providerError = recordOf(chunk['error'])
    if (providerError !== undefined) {
      const providerMessage = providerError['message']
      yield buildErrorChunk(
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
  const toolCalls = assembleToolCalls(drafts)
  if (toolCalls === undefined) {
    yield buildErrorChunk(LLM_CODE.STREAM_INVALID, 'tool call is missing an id or name')
    return
  }
  for (const call of toolCalls) {
    yield { type: 'tool-call', call }
  }
  if (usage !== undefined) {
    yield { type: 'usage', inputTokens: usage.inputTokens, outputTokens: usage.outputTokens }
  }
  yield { type: 'finish', reason: finishReason ?? 'other' }
}
