import { COMMAND_CODE } from '../constants/index.ts'
import type { CommandCode, CommandResult } from '../types/index.ts'

/** Wraps tool JSON data as an expected success result. */
export function buildSuccessResult(data: Readonly<Record<string, unknown>>): CommandResult {
  return { success: true, data, code: COMMAND_CODE.SUCCESS, logType: 'info' }
}

/** Expected tool failure: still success at the capability boundary, with an error JSON object. */
export function buildToolFailureResult(
  code: CommandCode,
  reason: string,
  extra?: Readonly<Record<string, unknown>>,
): CommandResult {
  return buildSuccessResult({ error: code, message: reason, ...(extra ?? {}) })
}

/** Unexpected program error: the only case with success: false. */
export function buildInternalFailureResult(reason: string): CommandResult {
  return {
    success: false,
    data: null,
    code: COMMAND_CODE.INTERNAL_ERROR,
    logType: 'error',
    reason,
  }
}
