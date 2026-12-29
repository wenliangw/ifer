import type { LLMMessage } from './message.ts'
import type { ToolDefinition } from './tool.ts'

/** Arguments for one streaming chat completion request. */
export interface LLMRequest {
  /** Messages in conversation order; the adapter adds no system prompt of its own. */
  readonly messages: readonly LLMMessage[]
  /** Function tools the model may call. Omit or pass an empty list for a plain reply. */
  readonly tools?: readonly ToolDefinition[]
}

/** Options for one streaming chat completion call. */
export interface LLMStreamOptions {
  /** Cancels the HTTP request and the stream; the stream ends with an `LLM_ABORTED` error chunk. */
  readonly signal?: AbortSignal
}
