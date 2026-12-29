import type { ToolCall } from '@ifer-ai/llm'

/** Result of collecting one streaming model step, including any requested tool calls. */
export type ModelStepResult =
  | {
      readonly ok: true
      readonly text: string
      readonly toolCalls: readonly ToolCall[]
    }
  | { readonly ok: false; readonly reason: string }
