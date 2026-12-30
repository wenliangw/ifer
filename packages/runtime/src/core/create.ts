import { DEFAULT_RUNTIME_MAX_STEPS } from '../constants/index.ts'
import type { Runtime, RuntimeOptions } from '../types/index.ts'
import { runRuntime } from './run/index.ts'

/** Creates the neutral runtime loop over an injected model client. */
export function createRuntime(options: RuntimeOptions): Runtime {
  const maxSteps = options.maxSteps ?? DEFAULT_RUNTIME_MAX_STEPS
  if (!Number.isInteger(maxSteps) || maxSteps < 1) {
    throw new TypeError('maxSteps must be a positive integer')
  }
  return {
    run: (input) => runRuntime(options.llm, maxSteps, input),
  }
}
