import type { LLMMessage } from '@ifer-ai/llm'
import type {
  Runtime,
  RuntimeOutcome,
  RuntimeResult,
  RuntimeToolset,
  Session,
} from '@ifer-ai/runtime'
import type {
  HarnessMemoryInput,
  HarnessMemoryOptions,
  HarnessMemoryResult,
  HarnessRouteMemoryInput,
  HarnessRouteMemoryResult,
} from './memory.ts'

/** Options for `createHarness`. */
export interface HarnessOptions {
  readonly runtime: Runtime
  readonly instructions: string
  /** Tools allowed for this agent; omitted means no tools. */
  readonly toolsets?: readonly RuntimeToolset[]
  /** Optional session for recording turns, steps and derived message history. */
  readonly session?: Session
  /** Optional memory-pipeline wiring used by `curateMemory`. */
  readonly memory?: HarnessMemoryOptions
}

/** One user message, plus optional prior messages when no session is attached. */
export interface HarnessInput {
  readonly message: string
  /** Must be omitted when `HarnessOptions.session` is attached. */
  readonly history?: readonly LLMMessage[]
}

/** Minimal agent orchestration: instructions and allowed toolsets over a runtime. */
export interface Harness {
  run(input: HarnessInput): Promise<RuntimeResult<RuntimeOutcome>>
  /** Curates one explicit memory candidate into the configured memory pipeline. */
  curateMemory(input: HarnessMemoryInput): Promise<HarnessMemoryResult>
  /** Returns routed memory candidates; the context layer decides what to inject. */
  routeMemory(input: HarnessRouteMemoryInput): Promise<HarnessRouteMemoryResult>
}
