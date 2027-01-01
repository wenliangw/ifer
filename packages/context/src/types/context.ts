import type { LLMMessage, Tokenizer, ToolDefinition } from '@ifer-ai/llm'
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

/** Model window and output reservation used for a context validation. */
export interface ContextBudget {
  readonly contextLength: number
  readonly maxOutputTokens: number
}

/** Optional tokenizer injection; defaults to the conservative tokenizer. */
export interface ContextOptions {
  readonly tokenizer?: Tokenizer
}

/** Inputs for validating whether a context request fits a model window. */
export interface ContextValidationInput extends ContextInput {
  readonly tools?: readonly ToolDefinition[]
  readonly budget: ContextBudget
}

/** Result of one context budget validation. */
export interface ContextValidation {
  readonly ok: boolean
  readonly inputTokens: number
  readonly inputBudget: number
  readonly contextLength: number
  readonly maxOutputTokens: number
  readonly reason?: string
}

/** Minimal context assembler and validator. */
export interface Context {
  assemble(input: ContextInput): ContextOutcome
  validate(input: ContextValidationInput): ContextValidation
}
