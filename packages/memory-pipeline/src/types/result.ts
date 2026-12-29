import type { LogResult } from '@ifer-ai/logger/types'
import type { MemoryPipelineCode } from './codes.ts'

/**
 * Result of a memory-pipeline operation: the log half joined with the outcome. Success
 * has `data`; failure has `data: null` and an error-level code.
 */
export type MemoryPipelineResult<T> =
  | (LogResult & {
      readonly success: true
      readonly data: T
      readonly code: MemoryPipelineCode
    })
  | (LogResult & {
      readonly success: false
      readonly data: null
      readonly code: MemoryPipelineCode
    })
