import { createHash } from 'node:crypto'
import { MEMORY_CODE } from '../constants/index.ts'
import type { MemoryCode, MemoryResult } from '../types/index.ts'

/** Extracts a message from an unknown thrown value. */
export function messageOf(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

/** Lowercase hex SHA-256 of a UTF-8 string. */
export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** Narrows an unknown value to a plain object (not null, not an array). */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function successResult<T>(data: T): MemoryResult<T> {
  return { success: true, data, code: MEMORY_CODE.SUCCESS, logType: 'info' }
}

export function failureResult<T>(code: MemoryCode, reason?: string): MemoryResult<T> {
  if (reason === undefined) {
    return { success: false, data: null, code, logType: 'error' }
  }
  return { success: false, data: null, code, logType: 'error', reason }
}
