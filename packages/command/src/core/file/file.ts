import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { COMMAND_CODE } from '../../constants/codes.ts'
import type { CommandResult } from '../../types/result.ts'
import { messageOf } from '../../utils/errors.ts'
import { successResult, toolFailure } from '../../utils/result.ts'
import { safePath } from './path.ts'

/** Runs the `read_file` command and returns the file content as-is. */
export function readTextFile(root: string, path: string): CommandResult {
  const safe = safePath(root, path)
  if (!safe.ok) {
    const code = safe.outside ? COMMAND_CODE.PATH_OUTSIDE : COMMAND_CODE.READ_FAILED
    return toolFailure(code, safe.reason)
  }
  try {
    const content = readFileSync(safe.path, 'utf8')
    return successResult({ content })
  } catch (error) {
    return toolFailure(COMMAND_CODE.READ_FAILED, messageOf(error))
  }
}

/** Runs the `write_file` command and returns the written path and byte count. */
export function writeTextFile(root: string, path: string, content: string): CommandResult {
  const safe = safePath(root, path)
  if (!safe.ok) {
    const code = safe.outside ? COMMAND_CODE.PATH_OUTSIDE : COMMAND_CODE.WRITE_FAILED
    return toolFailure(code, safe.reason)
  }
  try {
    mkdirSync(dirname(safe.path), { recursive: true })
    writeFileSync(safe.path, content, 'utf8')
    return successResult({ path, bytes: Buffer.byteLength(content, 'utf8') })
  } catch (error) {
    return toolFailure(COMMAND_CODE.WRITE_FAILED, messageOf(error))
  }
}
