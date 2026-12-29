import { runBash } from './bash/index.ts'
import { COMMAND_CODE } from '../constants/index.ts'
import { readTextFile, writeTextFile } from './file/index.ts'
import type { CommandExecuteOptions, CommandResult } from '../types/index.ts'
import { buildInternalFailureResult, messageOf, recordOf, buildToolFailureResult } from '../utils/index.ts'

function readRequiredString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key]
  if (typeof value !== 'string' || value === '') {
    return undefined
  }
  return value
}

async function dispatch(
  root: string,
  name: string,
  argumentsText: string,
  options: CommandExecuteOptions,
): Promise<CommandResult> {
  if (name !== 'read_file' && name !== 'write_file' && name !== 'bash') {
    return buildToolFailureResult(COMMAND_CODE.UNKNOWN, `unknown command: ${name}`)
  }
  if (options.signal?.aborted === true) {
    return buildToolFailureResult(COMMAND_CODE.ABORTED, 'request was aborted')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(argumentsText)
  } catch (error) {
    return buildToolFailureResult(COMMAND_CODE.INVALID_ARGUMENTS, messageOf(error))
  }
  const args = recordOf(parsed)
  if (args === undefined) {
    return buildToolFailureResult(COMMAND_CODE.INVALID_ARGUMENTS, 'arguments must be a JSON object')
  }
  if (name === 'read_file') {
    const path = readRequiredString(args, 'path')
    if (path === undefined) {
      return buildToolFailureResult(COMMAND_CODE.INVALID_ARGUMENTS, 'path must be a non-empty string')
    }
    return readTextFile(root, path)
  }
  if (name === 'write_file') {
    const path = readRequiredString(args, 'path')
    if (path === undefined) {
      return buildToolFailureResult(COMMAND_CODE.INVALID_ARGUMENTS, 'path must be a non-empty string')
    }
    const content = args['content']
    if (typeof content !== 'string') {
      return buildToolFailureResult(COMMAND_CODE.INVALID_ARGUMENTS, 'content must be a string')
    }
    return writeTextFile(root, path, content)
  }
  const command = readRequiredString(args, 'command')
  if (command === undefined) {
    return buildToolFailureResult(COMMAND_CODE.INVALID_ARGUMENTS, 'command must be a non-empty string')
  }
  return runBash(root, command, options)
}

/** Executes one raw tool call; unexpected exceptions become the only success: false result. */
export async function executeCommand(
  root: string,
  name: string,
  argumentsText: string,
  options: CommandExecuteOptions = {},
): Promise<CommandResult> {
  try {
    return await dispatch(root, name, argumentsText, options)
  } catch (error) {
    return buildInternalFailureResult(messageOf(error))
  }
}
