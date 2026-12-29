import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { parseDocument } from 'yaml'
import { CONFIG_CODE } from '../constants/index.ts'
import { CONFIG_DIR_NAME, CONFIG_FILE_NAME } from '../constants/index.ts'
import { isMapping } from '../lookup/index.ts'
import type { ConfigCode } from '../types/index.ts'
import type { FileRead, WriteOutcome } from '../types/index.ts'

export function resolveDefaultConfigFile(home: string = homedir()): string {
  return join(home, CONFIG_DIR_NAME, CONFIG_FILE_NAME)
}

/**
 * Reads and parses the file. A missing file is not an error: it reads as an empty mapping,
 * because "not configured yet" is the normal starting state.
 */
export function readConfig(file: string): FileRead {
  let text = ''
  if (existsSync(file)) {
    try {
      text = readFileSync(file, 'utf8')
    } catch (failure) {
      return buildFileFailure(CONFIG_CODE.FILE_UNREADABLE, file, (failure as Error).message)
    }
  }

  if (text === '') {
    return { ok: true, text, data: {} }
  }

  const document = parseDocument(text)
  const firstError = document.errors[0]
  if (firstError) {
    return buildFileFailure(CONFIG_CODE.PARSE_FAILED, file, firstError.message)
  }

  const parsed = document.toJS() as unknown
  if (parsed === null || parsed === undefined) {
    return { ok: true, text, data: {} }
  }
  if (!isMapping(parsed)) {
    return buildFileFailure(CONFIG_CODE.TOP_LEVEL_NOT_MAPPING, file, 'top level is not a mapping')
  }

  return { ok: true, text, data: parsed }
}

/**
 * Sets one path and writes the file back.
 *
 * The file is edited as a yaml `Document` rather than re-serialized from a plain object,
 * so hand-written comments and key order survive. The write itself is a temp file plus a
 * rename: a half-written config is worse than none.
 */
export function writeConfig(file: string, path: readonly string[], value: unknown): WriteOutcome {
  const read = readConfig(file)
  if (!read.ok) {
    return { ok: false, reason: read.reason, detail: read.detail }
  }

  const blocked = findNonMappingAncestor(read.data, path)
  if (blocked !== undefined) {
    return { ok: false, reason: CONFIG_CODE.NOT_A_MAPPING, detail: { file, path: blocked } }
  }

  const document = parseDocument(read.text === '' ? '' : read.text)
  document.setIn([...path], value)
  const next = document.toString()

  // Serialization always ends with a newline; a file that had none is not a real change.
  if (next.trimEnd() === read.text.trimEnd()) {
    return { ok: true, changed: false }
  }

  try {
    writeAtomically(file, next)
  } catch (failure) {
    return buildFileFailure(CONFIG_CODE.WRITE_FAILED, file, (failure as Error).message)
  }

  return { ok: true, changed: true }
}

/**
 * Returns the first segment whose existing value is not a mapping, when `path` would write
 * under it. YAML `setIn` throws in that case; reporting it as a code keeps `write` a plain
 * result.
 */
function findNonMappingAncestor(data: Record<string, unknown>, path: readonly string[]): string | undefined {
  let cursor: unknown = data
  for (let index = 0; index < path.length - 1; index += 1) {
    const segment = path[index]
    if (segment === undefined || !isMapping(cursor)) {
      return path.slice(0, index).join('.')
    }
    if (!Object.hasOwn(cursor, segment)) {
      return undefined
    }
    cursor = cursor[segment]
  }
  return isMapping(cursor) ? undefined : path.slice(0, -1).join('.')
}

function writeAtomically(file: string, text: string): void {
  const directory = dirname(file)
  if (!existsSync(directory)) {
    mkdirSync(directory, { recursive: true })
  }
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`
  try {
    writeFileSync(temporary, text, 'utf8')
    renameSync(temporary, file)
  } catch (failure) {
    try {
      rmSync(temporary, { force: true })
    } catch {
      // Keep the original write failure.
    }
    throw failure
  }
}

function buildFileFailure(
  reason: ConfigCode,
  file: string,
  detail: string,
): { ok: false; reason: ConfigCode; detail: Record<string, unknown> } {
  return { ok: false, reason, detail: { file, detail } }
}
