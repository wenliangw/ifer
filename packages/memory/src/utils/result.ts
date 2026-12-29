import { MEMORY_CODE } from '../constants/index.ts'
import type { MemoryCode, MemoryResult } from '../types/index.ts'

/** Wraps memory data as a success result. */
export function buildSuccessResult<T>(data: T): MemoryResult<T> {
  return { success: true, data, code: MEMORY_CODE.SUCCESS, logType: 'info' }
}

/** Wraps a memory failure with its stable code and optional detail. */
export function buildFailureResult<T>(code: MemoryCode, reason?: string): MemoryResult<T> {
  if (reason === undefined) {
    return { success: false, data: null, code, logType: 'error' }
  }
  return { success: false, data: null, code, logType: 'error', reason }
}
