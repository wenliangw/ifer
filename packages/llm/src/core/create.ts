import { resolveDefaultModel } from '../config/model.ts'
import { streamChat } from '../stream/stream.ts'
import type { LLMConfig } from '../types/config.ts'
import type { LLM } from '../types/llm.ts'

/**
 * Creates a model client for the configured default model. Invalid configuration does not
 * throw here; the first stream call yields an `LLM_INVALID_CONFIG` error chunk.
 */
export function createLLM(config: LLMConfig): LLM {
  const resolution = resolveDefaultModel(config)
  return {
    stream: (request, options) => streamChat(resolution, request, options),
  }
}
