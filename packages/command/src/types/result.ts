import type { LogResult } from '@ifer-ai/logger/types'
import type { CommandCode } from './codes.ts'

/** Facts about one command execution, for the runtime, logs and UI. */
export interface CommandDetails {
  readonly name: string
  readonly durationMs: number
  /** Bash details. */
  readonly command?: string
  readonly cwd?: string
  readonly exitCode?: number
  readonly stdout?: string
  readonly stderr?: string
  /** File details. */
  readonly path?: string
  readonly bytes?: number
  /** Tool-level failure text; its absence means no tool-level error was recorded. */
  readonly error?: string
}

/** The result of one tool call, both model-facing output and structured details. */
export interface CommandData {
  /** Text returned to the model as the tool result. */
  readonly content: string
  readonly details: CommandDetails
}

/** Result of `execute`: expected tool outcomes are success with data; failure is program error. */
export type CommandResult =
  | (LogResult & {
      readonly success: true
      readonly data: CommandData
      readonly code: CommandCode
    })
  | (LogResult & {
      readonly success: false
      readonly data: null
      readonly code: CommandCode
    })
