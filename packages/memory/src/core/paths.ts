import { realpathSync, statSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { MEMORY_RECORD_EXTENSION } from '../constants/index.ts'
import type { MemoryLocation } from '../types/index.ts'

/** Resolves the memory root to an absolute existing directory. */
export function resolveMemoryRoot(root: string): string {
  if (!isAbsolute(root)) {
    throw new TypeError('root must be an absolute path')
  }
  let real: string
  try {
    real = realpathSync(root)
  } catch {
    throw new TypeError('root must be an existing directory')
  }
  if (!statSync(real).isDirectory()) {
    throw new TypeError('root must be a directory')
  }
  return real
}

/** A safe single path segment for scenario/project/id values. */
export function isSafeSegment(value: string): boolean {
  return (
    value.length > 0 &&
    value !== '.' &&
    value !== '..' &&
    !value.includes('/') &&
    !value.includes('\\') &&
    !value.includes('\0')
  )
}

/** Relative path of the record file, using `/` separators. */
export function recordRelativePath(location: MemoryLocation): string {
  if (!isSafeSegment(location.scenario)) {
    throw new Error('scenario must be a safe path segment')
  }
  if (!isSafeSegment(location.id)) {
    throw new Error('id must be a safe path segment')
  }
  const segments = ['scenarios', location.scenario]
  if (location.scope === 'project') {
    if (location.project === undefined || !isSafeSegment(location.project)) {
      throw new Error('project must be a safe path segment')
    }
    segments.push('features', location.project)
  }
  segments.push('records', location.kind, `${location.id}${MEMORY_RECORD_EXTENSION}`)
  return segments.join('/')
}

/** Absolute path of a record from its relative path. */
export function recordAbsolutePath(root: string, relativePath: string): string {
  return join(root, ...relativePath.split('/'))
}

function isRecordPath(segments: readonly string[]): boolean {
  if (segments.length === 5) {
    return segments[0] === 'scenarios' && segments[2] === 'records'
  }
  if (segments.length === 7) {
    return segments[0] === 'scenarios' && segments[2] === 'features' && segments[4] === 'records'
  }
  return false
}

/** Walks `scenarios/` and returns sorted record paths relative to the root. */
export async function scanRecordFiles(root: string): Promise<string[]> {
  const files: string[] = []
  const walk = async (directory: string, segments: readonly string[]): Promise<void> => {
    let entries
    try {
      entries = await readdir(directory, { withFileTypes: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return
      }
      throw error
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) {
        continue
      }
      const nextSegments = [...segments, entry.name]
      if (entry.isDirectory()) {
        await walk(join(directory, entry.name), nextSegments)
        continue
      }
      if (!entry.isFile() || !entry.name.endsWith(MEMORY_RECORD_EXTENSION)) {
        continue
      }
      if (isRecordPath(nextSegments)) {
        files.push(nextSegments.join('/'))
      }
    }
  }
  await walk(join(root, 'scenarios'), ['scenarios'])
  return files.sort()
}
