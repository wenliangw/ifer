import type { LogResult } from '@ifer-ai/logger/types'
import type { MemoryCode } from './codes.ts'

/**
 * Result of a memory read/list: the log half (code, logType, optional reason) joined with
 * the outcome. Success has `data`; failure has `data: null` and an error-level code.
 */
export type MemoryResult<T> =
  | (LogResult & {
      readonly success: true
      readonly data: T
      readonly code: MemoryCode
    })
  | (LogResult & {
      readonly success: false
      readonly data: null
      readonly code: MemoryCode
    })
