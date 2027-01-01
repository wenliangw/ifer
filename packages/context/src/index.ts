/**
 * @ifer-ai/context — minimal deterministic model-context assembly.
 *
 * Prepends instructions and optional candidate memory leaves to conversation messages and
 * validates explicit model budgets with a conservative tokenizer. Compression and memory-driven
 * policies are outside this minimal package.
 */

export { createContext } from './core/index.ts'
export type {
  Context,
  ContextBudget,
  ContextInput,
  ContextOptions,
  ContextOutcome,
  ContextValidation,
  ContextValidationInput,
} from './types/index.ts'
