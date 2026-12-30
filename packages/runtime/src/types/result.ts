import type { LogResult } from '@ifer-ai/logger/types'
import type { RuntimeCode } from './codes.ts'

/** Result of one runtime run. */
export type RuntimeResult<T> =
  | (LogResult & {
      readonly success: true
      readonly data: T
      readonly code: RuntimeCode
    })
  | (LogResult & {
      readonly success: false
      readonly data: null
      readonly code: RuntimeCode
    })
