import type { LLM, LLMMessage } from '@ifer-ai/llm'
import type { RuntimeResult } from './result.ts'
import type { Session } from './session.ts'
import type { RuntimeToolset } from './tool.ts'

/** Only the streaming surface of an `@ifer-ai/llm` client is needed. */
export type RuntimeModel = Pick<LLM, 'stream'>

/** Options for `createRuntime`. */
export interface RuntimeOptions {
  readonly llm: RuntimeModel
  /** Maximum number of model steps per run; defaults to 8. */
  readonly maxSteps?: number
}

/** One runtime run: input messages plus the toolsets available to this run. */
export interface RuntimeRunInput {
  readonly messages: readonly LLMMessage[]
  readonly toolsets?: readonly RuntimeToolset[]
  /** Optional session event log to record step and tool events into. */
  readonly session?: Session
  /** Turn id used for session events; required when `session` is present. */
  readonly turnId?: string
}

/** The final state of a completed run. */
export interface RuntimeOutcome {
  /** Full message history, including assistant tool calls and tool results. */
  readonly messages: readonly LLMMessage[]
  /** Final assistant text. */
  readonly text: string
  /** Number of model steps executed. */
  readonly steps: number
}

/** Neutral execution engine: mechanical tool-call loop over an injected model client. */
export interface Runtime {
  run(input: RuntimeRunInput): Promise<RuntimeResult<RuntimeOutcome>>
}
