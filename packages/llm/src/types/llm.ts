import type { LLMChunk } from './chunk.ts'
import type { LLMRequest, LLMStreamOptions } from './request.ts'

/** A chat model client bound to the configured default model. */
export interface LLM {
  /**
   * Streams one chat completion as normalized chunks.
   *
   * Yields text and reasoning deltas as they arrive, complete tool calls after the provider
   * stream ends, optional usage, then either a `finish` chunk or a terminal `error` chunk.
   * Expected failures (invalid config, HTTP, transport, malformed stream, abort, timeout)
   * arrive as the error chunk instead of throwing.
   */
  stream(request: LLMRequest, options?: LLMStreamOptions): AsyncIterable<LLMChunk>
}
