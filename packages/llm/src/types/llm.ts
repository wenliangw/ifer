import type { LLMChunk } from './chunk.ts'
import type { LLMModelInfo } from './config.ts'
import type { LLMRequest, LLMStreamOptions } from './request.ts'

/** A chat model client for one configured model catalog. */
export interface LLM {
  /** Lists configured model profiles for selection; credentials and base URLs are omitted. */
  listModels(): readonly LLMModelInfo[]

  /**
   * Streams one chat completion for `options.modelId`, defaulting to the config's `default`.
   *
   * Yields text and reasoning deltas as they arrive, complete tool calls after the provider
   * stream ends, optional usage, then either a `finish` chunk or a terminal `error` chunk.
   * Expected failures (invalid config, HTTP, transport, malformed stream, abort, timeout)
   * arrive as the error chunk instead of throwing.
   */
  stream(request: LLMRequest, options?: LLMStreamOptions): AsyncIterable<LLMChunk>
}
