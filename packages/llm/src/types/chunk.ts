import type { LogResult } from '@ifer-ai/logger/types'
import type { LLMCode } from './codes.ts'
import type { ToolCall } from './tool.ts'

/** Why the provider stopped generating for this response. */
export type LLMFinishReason = 'stop' | 'tool-calls' | 'length' | 'content-filter' | 'other'

/** Token usage reported by the provider for this request. */
export interface LLMUsage {
  readonly inputTokens: number
  readonly outputTokens: number
}

/** A failure delivered in-band as the terminal chunk; no exception escapes the stream. */
export type LLMErrorChunk = LogResult & {
  readonly type: 'error'
  readonly code: LLMCode
}

/** One normalized event from a streaming chat completion. */
export type LLMChunk =
  | { readonly type: 'text'; readonly delta: string }
  | { readonly type: 'reasoning'; readonly delta: string }
  | { readonly type: 'tool-call'; readonly call: ToolCall }
  | ({ readonly type: 'usage' } & LLMUsage)
  | { readonly type: 'finish'; readonly reason: LLMFinishReason }
  | LLMErrorChunk
