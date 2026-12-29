import { SKILL_CODE } from '../constants/index.ts'
import type { SkillCode, SkillResult } from '../types/index.ts'

/** Wraps skill data as a success result. */
export function buildSuccessResult<T>(data: T): SkillResult<T> {
  return { success: true, data, code: SKILL_CODE.SUCCESS, logType: 'info' }
}

/** Wraps a skill failure with its stable code and optional detail. */
export function buildFailureResult<T>(code: SkillCode, reason?: string): SkillResult<T> {
  if (reason === undefined) {
    return { success: false, data: null, code, logType: 'error' }
  }
  return { success: false, data: null, code, logType: 'error', reason }
}
