/**
 * @ifer-ai/context — minimal deterministic model-context assembly.
 *
 * Prepends instructions and optional candidate memory leaves to conversation messages. Token
 * budgets, compression and memory-driven policies are outside this minimal package.
 */

export { createContext } from './core/index.ts'
export type { Context, ContextInput, ContextOutcome } from './types/index.ts'
