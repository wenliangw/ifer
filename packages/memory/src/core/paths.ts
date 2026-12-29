import { realpathSync, statSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import {
  MEMORY_KINDS,
  MEMORY_RECORD_EXTENSION,
  MEMORY_SCENARIOS_DIRECTORY,
  MEMORY_SLUG,
} from '../constants/index.ts'
import type { MemoryKind, MemoryPathInfo } from '../types/index.ts'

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

/**
 * Parses one memory-tree leaf path: `scenarios/<scenario>/<kind>/<area...>.md`.
 * Returns undefined for non-leaf or invalid paths.
 */
export function parseMemoryPath(path: string): MemoryPathInfo | undefined {
  const segments = path.split('/')
  if (segments.length < 4 || segments[0] !== MEMORY_SCENARIOS_DIRECTORY) {
    return undefined
  }
  const scenario = segments[1]
  const kind = segments[2]
  const fileName = segments[segments.length - 1]
  if (scenario === undefined || kind === undefined || fileName === undefined) {
    return undefined
  }
  if (!MEMORY_SLUG.test(scenario) || !MEMORY_SLUG.test(kind)) {
    return undefined
  }
  if (!fileName.endsWith(MEMORY_RECORD_EXTENSION)) {
    return undefined
  }
  const leaf = fileName.slice(0, -MEMORY_RECORD_EXTENSION.length)
  if (!MEMORY_SLUG.test(leaf)) {
    return undefined
  }
  if (!(MEMORY_KINDS as readonly string[]).includes(kind)) {
    return undefined
  }
  const area = segments.slice(3, -1)
  if (area.some((segment) => !MEMORY_SLUG.test(segment))) {
    return undefined
  }
  return { path, scenario, kind: kind as MemoryKind, area, leaf }
}

/** Parses a folder prefix under `scenarios/`, for scoped listing. */
export function parseMemoryPrefix(prefix: string): readonly string[] | undefined {
  const segments = prefix.split('/')
  if (segments.length < 2 || segments[0] !== MEMORY_SCENARIOS_DIRECTORY) {
    return undefined
  }
  const scenario = segments[1]
  if (scenario === undefined || !MEMORY_SLUG.test(scenario)) {
    return undefined
  }
  if (segments.length >= 3) {
    const kind = segments[2]
    if (kind === undefined || !MEMORY_SLUG.test(kind)) {
      return undefined
    }
    if (!(MEMORY_KINDS as readonly string[]).includes(kind)) {
      return undefined
    }
  }
  if (segments.slice(3).some((segment) => !MEMORY_SLUG.test(segment))) {
    return undefined
  }
  return segments
}

/** Parses a folder path for directory listing, defaulting to the scenarios root. */
export function parseMemoryListingPath(path?: string): readonly string[] | undefined {
  const value = path ?? MEMORY_SCENARIOS_DIRECTORY
  const segments = value.split('/')
  if (segments[0] !== MEMORY_SCENARIOS_DIRECTORY) {
    return undefined
  }
  if (segments.some((segment) => segment.length === 0 || !MEMORY_SLUG.test(segment))) {
    return undefined
  }
  if (segments.length >= 3) {
    const kind = segments[2]
    if (kind === undefined || !(MEMORY_KINDS as readonly string[]).includes(kind)) {
      return undefined
    }
  }
  return segments
}

/** Absolute file path of one leaf under the memory root. */
export function resolveMemoryFilePath(root: string, relativePath: string): string {
  return join(root, ...relativePath.split('/'))
}

async function walkDirectory(directory: string, segments: readonly string[], files: string[]): Promise<void> {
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
      await walkDirectory(join(directory, entry.name), next, files)
      continue
    }
    if (entry.isFile() && entry.name.endsWith(MEMORY_RECORD_EXTENSION)) {
      files.push(next.join('/'))
    }
  }
}

/** Returns every `.md` file under `scenarios/` or a folder prefix, including invalid paths. */
export async function scanMemoryFiles(
  root: string,
  segments: readonly string[] = [MEMORY_SCENARIOS_DIRECTORY],
): Promise<string[]> {
  const files: string[] = []
  await walkDirectory(join(root, ...segments), [...segments], files)
  return files.sort()
}
