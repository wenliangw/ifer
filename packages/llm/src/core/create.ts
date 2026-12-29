import type { Config } from '@ifer-ai/config'
import {
  activeModelInfoOf,
  modelInfosOf,
  readModelCatalog,
  setActiveModel,
} from '../config/model.ts'
import { streamChat } from '../stream/stream.ts'
import type { LLM, LLMModelManager } from '../types/llm.ts'

/**
 * Creates a model client over the injected config instance. Config errors do not throw:
 * `model.list()` is empty, `model.get()` is undefined, `model.set()` returns a failure
 * result, and `stream()` yields an `LLM_INVALID_CONFIG` error chunk.
 */
export function createLLM(config: Config): LLM {
  const model: LLMModelManager = {
    list: () => modelInfosOf(readModelCatalog(config)),
    get: () => activeModelInfoOf(readModelCatalog(config)),
    set: (modelId) => setActiveModel(config, modelId),
  }
  return {
    model,
    stream: (request, options) => streamChat(config, request, options),
  }
}
