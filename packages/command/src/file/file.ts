import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { COMMAND_CODE } from '../constants/codes.ts'
import type { CommandResult } from '../types/result.ts'
import { messageOf } from '../utils/errors.ts'
import { successResult, toolFailure } from '../utils/result.ts'
import { elapsedMs } from '../utils/time.ts'
import { safePath } from './path.ts'

/** Runs the `read_file` command. */
export function readTextFile(
  root: string,
  path: string,
  startedAt: number,
): CommandResult {
  const safe = safePath(root, path)
  if (!safe.ok) {
    const code = safe.outside ? COMMAND_CODE.PATH_OUTSIDE : COMMAND_CODE.READ_FAILED
    return toolFailure(code, safe.reason, {
      name: 'read_file',
      durationMs: elapsedMs(startedAt),
      path,
    })
  }
  try {
    const content = readFileSync(safe.path, 'utf8')
    return successResult({
      content,
      details: {
        name: 'read_file',
        durationMs: elapsedMs(startedAt),
        path,
        bytes: Buffer.byteLength(content, 'utf8'),
      },
    })
  } catch (error) {
    return toolFailure(COMMAND_CODE.READ_FAILED, messageOf(error), {
      name: 'read_file',
      durationMs: elapsedMs(startedAt),
      path,
    })
  }
}

/** Runs the `write_file` command. */
export function writeTextFile(
  root: string,
  path: string,
  content: string,
  startedAt: number,
): CommandResult {
  const safe = safePath(root, path)
  if (!safe.ok) {
    const code = safe.outside ? COMMAND_CODE.PATH_OUTSIDE : COMMAND_CODE.WRITE_FAILED
    return toolFailure(code, safe.reason, {
      name: 'write_file',
      durationMs: elapsedMs(startedAt),
      path,
    })
  }
  try {
    mkdirSync(dirname(safe.path), { recursive: true })
    writeFileSync(safe.path, content, 'utf8')
    return successResult({
      content: 'ok',
      details: {
        name: 'write_file',
        durationMs: elapsedMs(startedAt),
        path,
        bytes: Buffer.byteLength(content, 'utf8'),
      },
    })
  } catch (error) {
    return toolFailure(COMMAND_CODE.WRITE_FAILED, messageOf(error), {
      name: 'write_file',
      durationMs: elapsedMs(startedAt),
      path,
    })
  }
}
