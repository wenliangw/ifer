import { modelInfosOf, resolveModels } from '../config/model.ts'
import { streamChat } from '../stream/stream.ts'
import type { LLMConfig } from '../types/config.ts'
import type { LLM } from '../types/llm.ts'

/**
 * Creates a model client over the configured model catalog. Invalid configuration does not
 * throw here: `listModels()` is empty and the first stream call yields an
 * `LLM_INVALID_CONFIG` error chunk.
 */
export function createLLM(config: LLMConfig): LLM {
  const resolution = resolveModels(config)
  return {
    listModels: () => modelInfosOf(resolution),
    stream: (request, options) => streamChat(resolution, request, options),
  }
}
