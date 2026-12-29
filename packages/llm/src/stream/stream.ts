import type { Config } from '@ifer-ai/config'
import { readModelCatalog } from '../config/model.ts'
import { LLM_CODE } from '../constants/codes.ts'
import { DEFAULT_TIMEOUT_MS, ERROR_BODY_LIMIT } from '../constants/defaults.ts'
import type { LLMChunk } from '../types/chunk.ts'
import type { LLMCode } from '../types/codes.ts'
import type { LLMHttpRequest, LLMRequest, LLMStreamOptions } from '../types/request.ts'
import { claudeChunksOf, claudeRequestOf } from '../request/claude.ts'
import { errorChunk, messageOf } from '../utils/errors.ts'
import { openAIChunksOf, openAIRequestOf } from '../request/openai.ts'
import { readSse } from './sse.ts'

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

/**
 * Streams one chat completion over the configured protocol, normalizing chunks and tool
 * call deltas before they are emitted.
 */
export async function* streamChat(
  config: Config,
  request: LLMRequest,
  options: LLMStreamOptions = {},
): AsyncGenerator<LLMChunk, void, void> {
  const resolution = readModelCatalog(config)
  if (!resolution.ok) {
    yield errorChunk(LLM_CODE.INVALID_CONFIG, resolution.reason)
    return
  }
  const model = resolution.models.get(resolution.activeId)
  if (model === undefined) {
    yield errorChunk(LLM_CODE.INVALID_CONFIG, `llm.models.${resolution.activeId} is missing`)
    return
  }
  const protocol = model.protocol ?? 'openai'
  let prepared: LLMHttpRequest
  try {
    prepared =
      protocol === 'claude'
        ? claudeRequestOf(model, request)
        : openAIRequestOf(model, request)
  } catch (error) {
    yield errorChunk(LLM_CODE.INVALID_REQUEST, messageOf(error))
    return
  }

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
      response = await fetch(prepared.url, {
        method: 'POST',
        headers: { ...prepared.headers },
        body: JSON.stringify(prepared.body),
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
      const reason =
        summarized === '' ? `HTTP ${response.status}` : `HTTP ${response.status}: ${summarized}`
      yield errorChunk(LLM_CODE.HTTP_ERROR, reason)
      return
    }
    if (response.body === null) {
      yield errorChunk(LLM_CODE.STREAM_INVALID, 'response has no body')
      return
    }
    const chunks =
      protocol === 'claude'
        ? claudeChunksOf(readSse(response.body))
        : openAIChunksOf(readSse(response.body))
    try {
      for await (const chunk of chunks) {
        yield chunk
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
  } finally {
    clearTimeout(timer)
    if (external !== undefined) {
      external.removeEventListener('abort', onAbort)
    }
    controller.abort()
  }
}
