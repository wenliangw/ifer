import { LLM_CODE } from '../constants/codes.ts'
import type { LLMCode } from '../types/codes.ts'
import type { LLMResult } from '../types/result.ts'

/** Success result: data plus info-level log metadata. */
export function successResult<T>(data: T): LLMResult<T> {
  return { success: true, data, code: LLM_CODE.SUCCESS, logType: 'info' }
}

/** Failure result: data is null; the log carries the stable code at error level. */
export function failureResult<T>(code: LLMCode, reason?: string): LLMResult<T> {
  if (reason === undefined) {
    return { success: false, data: null, code, logType: 'error' }
  }
  return { success: false, data: null, code, logType: 'error', reason }
}
