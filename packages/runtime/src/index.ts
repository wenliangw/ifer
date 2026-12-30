/**
 * @ifer-ai/runtime — neutral execution engine.
 *
 * Owns the mechanical loop: tool registry, model stepping, tool dispatch and tool-result
 * message flow. It knows nothing about memory, rules, roadmap, harnesses, hosts or UI.
 */

export { RUNTIME_CODE } from './constants/index.ts'
export { createRuntime, createToolRegistry } from './core/index.ts'
export type {
  Runtime,
  RuntimeCode,
  RuntimeModel,
  RuntimeOptions,
  RuntimeOutcome,
  RuntimeResult,
  RuntimeRunInput,
  RuntimeStepResult,
  RuntimeToolRegistry,
  RuntimeToolset,
} from './types/index.ts'
