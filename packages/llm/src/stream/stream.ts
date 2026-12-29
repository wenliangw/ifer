import type { Config } from '@ifer-ai/config'
import { readModelCatalog } from '../config/index.ts'
import { LLM_CODE } from '../constants/index.ts'
import { DEFAULT_TIMEOUT_MS, ERROR_BODY_LIMIT } from '../constants/index.ts'
import type { LLMChunk } from '../types/index.ts'
import type { LLMCode } from '../types/index.ts'
import type { LLMHttpRequest, LLMRequest, LLMStreamOptions } from '../types/index.ts'
import { claudeChunksOf, claudeRequestOf } from '../request/index.ts'
import { buildErrorChunk, messageOf } from '../utils/index.ts'
import { openAIChunksOf, openAIRequestOf } from '../request/index.ts'
import { readSse } from './sse.ts'

function codeForInterruption(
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

function reasonForInterruption(code: LLMCode, timeoutMs: number): string {
  if (code === LLM_CODE.TIMEOUT) {
    return `request timed out after ${timeoutMs}ms`
  }
  return 'request was aborted'
}

function summarizeErrorBody(text: string): string {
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
    yield buildErrorChunk(LLM_CODE.INVALID_CONFIG, resolution.reason)
    return
  }
  const model = resolution.models.get(resolution.activeId)
  if (model === undefined) {
    yield buildErrorChunk(LLM_CODE.INVALID_CONFIG, `llm.models.${resolution.activeId} is missing`)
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
    yield buildErrorChunk(LLM_CODE.INVALID_REQUEST, messageOf(error))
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
      const interrupted = codeForInterruption(external, timedOut)
      if (interrupted !== undefined) {
        yield buildErrorChunk(interrupted, reasonForInterruption(interrupted, timeoutMs))
        return
      }
      yield buildErrorChunk(LLM_CODE.REQUEST_FAILED, messageOf(error))
      return
    }
    if (!response.ok) {
      let detail = ''
      try {
        detail = await response.text()
      } catch {
        detail = ''
      }
      const summarized = summarizeErrorBody(detail)
      const reason =
        summarized === '' ? `HTTP ${response.status}` : `HTTP ${response.status}: ${summarized}`
      yield buildErrorChunk(LLM_CODE.HTTP_ERROR, reason)
      return
    }
    if (response.body === null) {
      yield buildErrorChunk(LLM_CODE.STREAM_INVALID, 'response has no body')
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
      const interrupted = codeForInterruption(external, timedOut)
      if (interrupted !== undefined) {
        yield buildErrorChunk(interrupted, reasonForInterruption(interrupted, timeoutMs))
        return
      }
      yield buildErrorChunk(LLM_CODE.REQUEST_FAILED, messageOf(error))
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
