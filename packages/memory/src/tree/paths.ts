import { realpathSync, statSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { MEMORY_KINDS, MEMORY_RECORD_EXTENSION } from '../constants/index.ts'
import type { MemoryKind, MemoryPathInfo } from '../types/index.ts'

const SLUG = new RegExp('^[a-z0-9]+(?:-[a-z0-9]+)*$')
const SCENARIOS = 'scenarios'

/** Resolves the memory root to an absolute existing directory. */
export function resolveTreeRoot(root: string): string {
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

/**
 * Parses one memory-tree leaf path: `scenarios/<scenario>/<kind>/<area...>.md`.
 * Returns undefined for non-leaf or invalid paths.
 */
export function parseMemoryPath(path: string): MemoryPathInfo | undefined {
  const segments = path.split('/')
  if (segments.length < 4 || segments[0] !== SCENARIOS) {
    return undefined
  }
  const scenario = segments[1]
  const kind = segments[2]
  const fileName = segments[segments.length - 1]
  if (scenario === undefined || kind === undefined || fileName === undefined) {
    return undefined
  }
  if (!SLUG.test(scenario) || !SLUG.test(kind)) {
    return undefined
  }
  if (!fileName.endsWith(MEMORY_RECORD_EXTENSION)) {
    return undefined
  }
  const leaf = fileName.slice(0, -MEMORY_RECORD_EXTENSION.length)
  if (!SLUG.test(leaf)) {
    return undefined
  }
  if (!(MEMORY_KINDS as readonly string[]).includes(kind)) {
    return undefined
  }
  const area = segments.slice(3, -1)
  if (area.some((segment) => !SLUG.test(segment))) {
    return undefined
  }
  return { path, scenario, kind: kind as MemoryKind, area, leaf }
}

export function leafAbsolutePath(root: string, relativePath: string): string {
  return join(root, ...relativePath.split('/'))
}

async function walk(
  directory: string,
  segments: readonly string[],
  files: string[],
): Promise<void> {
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
    const next = [...segments, entry.name]
    if (entry.isDirectory()) {
      await walk(join(directory, entry.name), next, files)
      continue
    }
    if (entry.isFile() && entry.name.endsWith(MEMORY_RECORD_EXTENSION)) {
      files.push(next.join('/'))
    }
  }
}

/** Returns every `.md` file under `scenarios/`, including invalid paths. */
export async function scanLeafFiles(root: string): Promise<string[]> {
  const files: string[] = []
  await walk(join(root, SCENARIOS), [SCENARIOS], files)
  return files.sort()
}
