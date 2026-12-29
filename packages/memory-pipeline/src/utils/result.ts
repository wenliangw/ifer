import { MEMORY_PIPELINE_CODE } from '../constants/index.ts'
import type { MemoryPipelineCode, MemoryPipelineResult } from '../types/index.ts'

/** Wraps pipeline data as a success result. */
export function buildSuccessResult<T>(data: T): MemoryPipelineResult<T> {
  return { success: true, data, code: MEMORY_PIPELINE_CODE.SUCCESS, logType: 'info' }
}

/** Wraps a pipeline failure with its stable code and optional detail. */
export function buildFailureResult<T>(code: MemoryPipelineCode, reason?: string): MemoryPipelineResult<T> {
  if (reason === undefined) {
    return { success: false, data: null, code, logType: 'error' }
  }
  return { success: false, data: null, code, logType: 'error', reason }
}
