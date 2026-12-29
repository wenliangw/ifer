import type { LogResult } from '@ifer-ai/logger/types'
import type { SkillCode } from './codes.ts'

/**
 * Result of a skill operation: the log half (code, logType, optional reason) joined with
 * the outcome. Success has `data`; failure has `data: null` and an error-level code.
 */
export type SkillResult<T> =
  | (LogResult & {
      readonly success: true
      readonly data: T
      readonly code: SkillCode
    })
  | (LogResult & {
      readonly success: false
      readonly data: null
      readonly code: SkillCode
    })
