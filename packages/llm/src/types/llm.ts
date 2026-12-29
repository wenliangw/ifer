import type { LLMChunk } from './chunk.ts'
import type { LLMModelInfo } from './config.ts'
import type { LLMRequest, LLMStreamOptions } from './request.ts'
import type { LLMResult } from './result.ts'

/** Model catalog and active-model management. */
export interface LLMModelManager {
  /** Lists configured model profiles for selection; credentials and base URLs are omitted. */
  list(): readonly LLMModelInfo[]
  /** Returns the active model, or undefined when the config is invalid or missing that model. */
  get(): LLMModelInfo | undefined
  /** Persists `llm.active` through the injected config; unknown ids fail without writing. */
  set(modelId: string): LLMResult<LLMModelInfo>
}

/** A chat model client over one injected config instance. */
export interface LLM {
  /** The configured model catalog and active-model selection. */
  readonly model: LLMModelManager

  /**
   * Streams one chat completion for the currently active model.
   *
   * Yields text and reasoning deltas as they arrive, complete tool calls after the provider
   * stream ends, optional usage, then either a `finish` chunk or a terminal `error` chunk.
   * Expected failures (invalid config, HTTP, transport, malformed stream, abort, timeout)
   * arrive as the error chunk instead of throwing.
   */
  stream(request: LLMRequest, options?: LLMStreamOptions): AsyncIterable<LLMChunk>
}
