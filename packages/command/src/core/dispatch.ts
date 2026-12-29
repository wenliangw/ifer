import { performance } from 'node:perf_hooks'
import { runBash } from '../bash/bash.ts'
import { COMMAND_CODE } from '../constants/codes.ts'
import { readTextFile, writeTextFile } from '../file/file.ts'
import type { CommandExecuteOptions } from '../types/command.ts'
import type { CommandResult } from '../types/result.ts'
import { messageOf } from '../utils/errors.ts'
import { recordOf } from '../utils/json.ts'
import { internalFailure, toolFailure } from '../utils/result.ts'
import { elapsedMs } from '../utils/time.ts'

function requiredString(args: Record<string, unknown>, key: string): string | undefined {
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
  startedAt: number,
): Promise<CommandResult> {
  if (name !== 'read_file' && name !== 'write_file' && name !== 'bash') {
    return toolFailure(COMMAND_CODE.UNKNOWN, `unknown command: ${name}`, {
      name,
      durationMs: elapsedMs(startedAt),
    })
  }
  if (options.signal?.aborted === true) {
    return toolFailure(COMMAND_CODE.ABORTED, 'request was aborted', {
      name,
      durationMs: elapsedMs(startedAt),
    })
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(argumentsText)
  } catch (error) {
    return toolFailure(COMMAND_CODE.INVALID_ARGUMENTS, messageOf(error), {
      name,
      durationMs: elapsedMs(startedAt),
    })
  }
  const args = recordOf(parsed)
  if (args === undefined) {
    return toolFailure(COMMAND_CODE.INVALID_ARGUMENTS, 'arguments must be a JSON object', {
      name,
      durationMs: elapsedMs(startedAt),
    })
  }
  if (name === 'read_file') {
    const path = requiredString(args, 'path')
    if (path === undefined) {
      return toolFailure(COMMAND_CODE.INVALID_ARGUMENTS, 'path must be a non-empty string', {
        name,
        durationMs: elapsedMs(startedAt),
      })
    }
    return readTextFile(root, path, startedAt)
  }
  if (name === 'write_file') {
    const path = requiredString(args, 'path')
    if (path === undefined) {
      return toolFailure(COMMAND_CODE.INVALID_ARGUMENTS, 'path must be a non-empty string', {
        name,
        durationMs: elapsedMs(startedAt),
      })
    }
    const content = args['content']
    if (typeof content !== 'string') {
      return toolFailure(COMMAND_CODE.INVALID_ARGUMENTS, 'content must be a string', {
        name,
        durationMs: elapsedMs(startedAt),
      })
    }
    return writeTextFile(root, path, content, startedAt)
  }
  const command = requiredString(args, 'command')
  if (command === undefined) {
    return toolFailure(COMMAND_CODE.INVALID_ARGUMENTS, 'command must be a non-empty string', {
      name,
      durationMs: elapsedMs(startedAt),
    })
  }
  return runBash(root, command, options, startedAt)
}

/** Executes one raw tool call; unexpected exceptions become the only success: false result. */
export async function executeCommand(
  root: string,
  name: string,
  argumentsText: string,
  options: CommandExecuteOptions = {},
): Promise<CommandResult> {
  const startedAt = performance.now()
  try {
    return await dispatch(root, name, argumentsText, options, startedAt)
  } catch (error) {
    return internalFailure(messageOf(error))
  }
}
