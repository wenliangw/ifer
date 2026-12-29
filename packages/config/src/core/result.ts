import { CONFIG_CODE } from '../constants/index.ts'
import type { ConfigCode } from '../types/index.ts'
import type { ConfigResult } from '../types/index.ts'

/** Success: the value with info-level log metadata. */
export function buildSuccessResult<T>(data: T): ConfigResult<T> {
  return { success: true, data, code: CONFIG_CODE.SUCCESS, logType: 'info' }
}

/** Failure: data is null; the log carries the stable code at error level, plus optional detail. */
export function buildFailureResult<T>(code: ConfigCode, reason?: string): ConfigResult<T> {
  if (reason === undefined) {
    return { success: false, data: null, code, logType: 'error' }
  }
  return { success: false, data: null, code, logType: 'error', reason }
}

/** Reads the plain-text detail a lower layer attached, when there is one. */
export function reasonFrom(detail: Readonly<Record<string, unknown>>): string | undefined {
  const value = detail['detail']
  return typeof value === 'string' ? value : undefined
}