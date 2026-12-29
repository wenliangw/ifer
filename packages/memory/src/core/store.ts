import { randomBytes, randomUUID } from 'node:crypto'
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { MEMORY_CODE, MEMORY_ID_PREFIX } from '../constants/index.ts'
import type {
  MemoryIssue,
  MemoryListFilter,
  MemoryPatch,
  MemoryPatchOptions,
  MemoryRecord,
  MemoryResult,
  MemoryScanResult,
  MemoryWriteInput,
} from '../types/index.ts'
import { failureResult, messageOf, sha256, successResult } from '../utils/index.ts'
import { buildMemoryRecord, parseMemoryFile, serializeMemoryRecord } from './format.ts'
import { isSafeSegment, recordAbsolutePath, recordRelativePath, scanRecordFiles } from './paths.ts'

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

/** Scan every valid record file; malformed files become issues, not failures. */
export async function scanMemory(root: string): Promise<MemoryScanResult> {
  const paths = await scanRecordFiles(root)
  const records: MemoryRecord[] = []
  const issues: MemoryIssue[] = []
  for (const relativePath of paths) {
    const absolutePath = recordAbsolutePath(root, relativePath)
    let text: string
    try {
      text = await readFile(absolutePath, 'utf8')
    } catch (error) {
      issues.push({ path: relativePath, reason: messageOf(error) })
      continue
    }
    const parsed = parseMemoryFile(text, relativePath)
    if (!parsed.ok) {
      issues.push({ path: relativePath, reason: parsed.reason })
      continue
    }
    records.push(parsed.record)
  }
  return { records, issues }
}

function matchesListFilter(record: MemoryRecord, filter: MemoryListFilter): boolean {
  if (filter.kind !== undefined && record.kind !== filter.kind) {
    return false
  }
  if (filter.scope !== undefined && record.scope !== filter.scope) {
    return false
  }
  if (filter.scenario !== undefined && record.scenario !== filter.scenario) {
    return false
  }
  if (filter.project !== undefined && record.project !== filter.project) {
    return false
  }
  if (filter.status !== undefined && record.status !== filter.status) {
    return false
  }
  if (filter.archive !== undefined && record.archive !== filter.archive) {
    return false
  }
  return true
}

function generateId(): string {
  return `${MEMORY_ID_PREFIX}${randomBytes(6).toString('hex')}`
}

async function writeAtomically(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const temporary = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`)
  try {
    await writeFile(temporary, content, 'utf8')
    await rename(temporary, path)
  } catch (error) {
    await rm(temporary, { force: true })
    throw error
  }
}

export async function readMemory(
  root: string,
  id: string,
): Promise<MemoryResult<MemoryRecord>> {
  if (!isSafeSegment(id)) {
    return failureResult<MemoryRecord>(MEMORY_CODE.INVALID_INPUT, 'id must be a safe path segment')
  }
  try {
    const scan = await scanMemory(root)
    const record = scan.records.find((candidate) => candidate.id === id)
    if (record === undefined) {
      return failureResult<MemoryRecord>(MEMORY_CODE.NOT_FOUND, `memory ${id} was not found`)
    }
    return successResult(record)
  } catch (error) {
    return failureResult<MemoryRecord>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
}

export async function listMemory(
  root: string,
  filter: MemoryListFilter = {},
): Promise<MemoryResult<readonly MemoryRecord[]>> {
  try {
    const scan = await scanMemory(root)
    const records = scan.records
      .filter((record) => matchesListFilter(record, filter))
      .sort((left, right) => left.path.localeCompare(right.path))
    return successResult(records)
  } catch (error) {
    return failureResult<readonly MemoryRecord[]>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
}

export async function writeMemory(
  root: string,
  input: MemoryWriteInput,
): Promise<MemoryResult<MemoryRecord>> {
  if (typeof input?.body !== 'string') {
    return failureResult<MemoryRecord>(MEMORY_CODE.INVALID_INPUT, 'body must be a string')
  }
  const now = new Date().toISOString()
  const id = input.id ?? generateId()
  const raw: Record<string, unknown> = {
    id,
    kind: input.kind,
    scope: input.scope,
    scenario: input.scenario,
    ...(input.project !== undefined ? { project: input.project } : {}),
    title: input.title,
    when: input.when ?? [],
    applies: input.applies ?? {},
    status: input.status ?? 'active',
    archive: input.archive ?? false,
    author: input.author ?? 'agent',
    created: now,
    updated: now,
    revision: 1,
    ...(input.supersedes !== undefined ? { supersedes: input.supersedes } : {}),
    ...(input.source !== undefined ? { source: input.source } : {}),
  }
  let draft: MemoryRecord
  try {
    draft = buildMemoryRecord(raw, input.body, '', '')
  } catch (error) {
    return failureResult<MemoryRecord>(MEMORY_CODE.INVALID_INPUT, messageOf(error))
  }
  let relativePath: string
  try {
    relativePath = recordRelativePath(draft)
  } catch (error) {
    return failureResult<MemoryRecord>(MEMORY_CODE.INVALID_PATH, messageOf(error))
  }
  try {
    const scan = await scanMemory(root)
    if (scan.records.some((record) => record.id === draft.id)) {
      return failureResult<MemoryRecord>(
        MEMORY_CODE.ALREADY_EXISTS,
        `memory ${draft.id} already exists`,
      )
    }
    const absolutePath = recordAbsolutePath(root, relativePath)
    if (await exists(absolutePath)) {
      return failureResult<MemoryRecord>(
        MEMORY_CODE.ALREADY_EXISTS,
        `memory ${draft.id} already exists`,
      )
    }
    const text = serializeMemoryRecord(draft)
    const fingerprint = sha256(text)
    await writeAtomically(absolutePath, text)
    return successResult({ ...draft, path: relativePath, fingerprint })
  } catch (error) {
    return failureResult<MemoryRecord>(MEMORY_CODE.WRITE_FAILED, messageOf(error))
  }
}

export async function patchMemory(
  root: string,
  id: string,
  patch: MemoryPatch,
  options: MemoryPatchOptions,
): Promise<MemoryResult<MemoryRecord>> {
  if (!isSafeSegment(id)) {
    return failureResult<MemoryRecord>(MEMORY_CODE.INVALID_INPUT, 'id must be a safe path segment')
  }
  if (typeof options?.expectedFingerprint !== 'string' || options.expectedFingerprint.length === 0) {
    return failureResult<MemoryRecord>(
      MEMORY_CODE.INVALID_INPUT,
      'expectedFingerprint is required',
    )
  }
  try {
    const scan = await scanMemory(root)
    const record = scan.records.find((candidate) => candidate.id === id)
    if (record === undefined) {
      return failureResult<MemoryRecord>(MEMORY_CODE.NOT_FOUND, `memory ${id} was not found`)
    }
    if (record.fingerprint !== options.expectedFingerprint) {
      return failureResult<MemoryRecord>(MEMORY_CODE.CONFLICT, 'fingerprint mismatch')
    }
    if (options.expectedRevision !== undefined && record.revision !== options.expectedRevision) {
      return failureResult<MemoryRecord>(MEMORY_CODE.CONFLICT, 'revision mismatch')
    }
    const body = patch.body ?? record.body
    if (typeof body !== 'string') {
      return failureResult<MemoryRecord>(MEMORY_CODE.INVALID_INPUT, 'body must be a string')
    }
    const now = new Date().toISOString()
    const supersedes = patch.supersedes ?? record.supersedes
    const source = patch.source ?? record.source
    const raw: Record<string, unknown> = {
      id: record.id,
      kind: record.kind,
      scope: record.scope,
      scenario: record.scenario,
      ...(record.project !== undefined ? { project: record.project } : {}),
      title: patch.title ?? record.title,
      when: patch.when ?? record.when,
      applies: patch.applies ?? record.applies,
      status: patch.status ?? record.status,
      archive: patch.archive ?? record.archive,
      author: record.author,
      created: record.created,
      updated: now,
      revision: record.revision + 1,
      ...(supersedes !== undefined ? { supersedes } : {}),
      ...(source !== undefined ? { source } : {}),
      ...(record.extra ?? {}),
    }
    let next: MemoryRecord
    try {
      next = buildMemoryRecord(raw, body, record.path, '')
    } catch (error) {
      return failureResult<MemoryRecord>(MEMORY_CODE.INVALID_INPUT, messageOf(error))
    }
    const text = serializeMemoryRecord(next)
    const fingerprint = sha256(text)
    await writeAtomically(recordAbsolutePath(root, record.path), text)
    return successResult({ ...next, fingerprint })
  } catch (error) {
    return failureResult<MemoryRecord>(MEMORY_CODE.WRITE_FAILED, messageOf(error))
  }
}

export async function checkMemory(root: string): Promise<readonly MemoryIssue[]> {
  try {
    const scan = await scanMemory(root)
    return scan.issues
  } catch (error) {
    return [{ path: '', reason: messageOf(error) }]
  }
}
