import { COMMAND_CODE } from '../constants/codes.ts'
import type { CommandCode } from '../types/codes.ts'
import type { CommandResult } from '../types/result.ts'

/** Wraps tool JSON data as an expected success result. */
export function successResult(data: Readonly<Record<string, unknown>>): CommandResult {
  return { success: true, data, code: COMMAND_CODE.SUCCESS, logType: 'info' }
}

/** Expected tool failure: still success at the capability boundary, with an error JSON object. */
export function toolFailure(
  code: CommandCode,
  reason: string,
  extra?: Readonly<Record<string, unknown>>,
): CommandResult {
  return successResult({ error: code, message: reason, ...(extra ?? {}) })
}

/** Unexpected program error: the only case with success: false. */
export function internalFailure(reason: string): CommandResult {
  return {
    success: false,
    data: null,
    code: COMMAND_CODE.INTERNAL_ERROR,
    logType: 'error',
    reason,
  }
}
