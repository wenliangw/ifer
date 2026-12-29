import { COMMAND_CODE } from '../constants/codes.ts'
import type { CommandCode } from '../types/codes.ts'
import type { CommandData, CommandDetails, CommandResult } from '../types/result.ts'

/** Wraps tool data as an expected success result. */
export function successResult(data: CommandData): CommandResult {
  return { success: true, data, code: COMMAND_CODE.SUCCESS, logType: 'info' }
}

/** Expected tool failure: still success at the capability boundary, with the error in data. */
export function toolFailure(
  code: CommandCode,
  reason: string,
  details: CommandDetails,
): CommandResult {
  return successResult({
    content: `${code}: ${reason}`,
    details: { ...details, error: reason },
  })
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
