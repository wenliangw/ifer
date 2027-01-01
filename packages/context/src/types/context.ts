import type { LLMMessage } from '@ifer-ai/llm'
import type { MemoryLeaf } from '@ifer-ai/memory'

/** Inputs for one minimal context assembly. */
export interface ContextInput {
  /** Base system instructions for the agent. */
  readonly instructions: string
  /** Conversation messages (history plus the current user message). */
  readonly messages: readonly LLMMessage[]
  /** Optional candidate memory leaves to inject as context. */
  readonly candidates?: readonly MemoryLeaf[]
}

/** The assembled messages ready to pass to a model. */
export interface ContextOutcome {
  readonly messages: readonly LLMMessage[]
}

/** Minimal context assembler. */
export interface Context {
  assemble(input: ContextInput): ContextOutcome
}
