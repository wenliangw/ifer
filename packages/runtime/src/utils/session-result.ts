import { SESSION_CODE } from '../constants/index.ts'
import type { SessionCode, SessionResult } from '../types/index.ts'

/** Wraps session data as a success result. */
export function buildSessionSuccessResult<T>(data: T): SessionResult<T> {
  return { success: true, data, code: SESSION_CODE.SUCCESS, logType: 'info' }
}

/** Wraps a session failure with its stable code and optional detail. */
export function buildSessionFailureResult<T>(
  code: SessionCode,
  reason?: string,
): SessionResult<T> {
  if (reason === undefined) {
    return { success: false, data: null, code, logType: 'error' }
  }
  return { success: false, data: null, code, logType: 'error', reason }
}
