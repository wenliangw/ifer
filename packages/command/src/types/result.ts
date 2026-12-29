import type { LogResult } from '@ifer-ai/logger/types'
import type { CommandCode } from './codes.ts'

/** Result of `execute`: expected tool outputs are success with JSON data; failure is program error. */
export type CommandResult =
  | (LogResult & {
      readonly success: true
      readonly data: Readonly<Record<string, unknown>>
      readonly code: CommandCode
    })
  | (LogResult & {
      readonly success: false
      readonly data: null
      readonly code: CommandCode
    })
