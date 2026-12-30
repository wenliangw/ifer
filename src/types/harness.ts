import type { LLMMessage } from '@ifer-ai/llm'
import type {
  Runtime,
  RuntimeOutcome,
  RuntimeResult,
  RuntimeToolset,
} from '@ifer-ai/runtime'

/** Options for `createHarness`. */
export interface HarnessOptions {
  readonly runtime: Runtime
  readonly instructions: string
  /** Tools allowed for this agent; omitted means no tools. */
  readonly toolsets?: readonly RuntimeToolset[]
}

/** One user message, plus optional prior messages to append after the instructions. */
export interface HarnessInput {
  readonly message: string
  readonly history?: readonly LLMMessage[]
}

/** Minimal agent orchestration: instructions and allowed toolsets over a runtime. */
export interface Harness {
  run(input: HarnessInput): Promise<RuntimeResult<RuntimeOutcome>>
}
