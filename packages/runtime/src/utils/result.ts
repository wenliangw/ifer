import { RUNTIME_CODE } from '../constants/index.ts'
import type { RuntimeCode, RuntimeResult } from '../types/index.ts'

/** Wraps runtime data as a success result. */
export function buildSuccessResult<T>(data: T): RuntimeResult<T> {
  return { success: true, data, code: RUNTIME_CODE.SUCCESS, logType: 'info' }
}

/** Wraps a runtime failure with its stable code and optional detail. */
export function buildFailureResult<T>(code: RuntimeCode, reason?: string): RuntimeResult<T> {
  if (reason === undefined) {
    return { success: false, data: null, code, logType: 'error' }
  }
  return { success: false, data: null, code, logType: 'error', reason }
}
