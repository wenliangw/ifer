import type { LLMErrorChunk } from '../types/chunk.ts'
import type { LLMCode } from '../types/codes.ts'

/** Builds a terminal error chunk with stable metadata. */
export function errorChunk(code: LLMCode, reason?: string): LLMErrorChunk {
  if (reason === undefined) {
    return { type: 'error', code, logType: 'error' }
  }
  return { type: 'error', code, logType: 'error', reason }
}

/** Extracts a message from an unknown thrown value. */
export function messageOf(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}
