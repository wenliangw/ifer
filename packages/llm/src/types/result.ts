import type { LogResult } from '@ifer-ai/logger/types'

/** Result of a synchronous model-management operation. */
export type LLMResult<T> =
  | (LogResult & { readonly success: true; readonly data: T })
  | (LogResult & { readonly success: false; readonly data: null })
