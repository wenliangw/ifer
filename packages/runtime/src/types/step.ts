import type { ToolCall } from '@ifer-ai/llm'

/** Result of collecting one model step: its text and requested tool calls, or a failure. */
export type RuntimeStepResult =
  | {
      readonly ok: true
      readonly text: string
      readonly toolCalls: readonly ToolCall[]
    }
  | { readonly ok: false; readonly reason: string }
