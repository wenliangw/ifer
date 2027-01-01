import type { LLMMessage } from './message.ts'
import type { LLMRequest } from './request.ts'
import type { ToolDefinition } from './tool.ts'

/** Counts tokens for text and model requests. Implementations may be exact or conservative. */
export interface Tokenizer {
  /** Counts tokens in one text payload. */
  countText(text: string): number
  /** Counts one serialized message list. */
  countMessages(messages: readonly LLMMessage[]): number
  /** Counts one serialized tool definition list. */
  countTools(tools: readonly ToolDefinition[]): number
  /** Counts the complete model request, including framing overhead. */
  countRequest(request: LLMRequest): number
}
