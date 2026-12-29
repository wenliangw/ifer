import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import {
  MEMORY_CODE,
  MEMORY_KINDS,
  MEMORY_RECORD_EXTENSION,
  MEMORY_SLUG,
} from '../../constants/index.ts'
import type {
  MemoryOverview,
  MemoryOverviewFolder,
  MemoryOverviewLeaf,
  MemoryResult,
} from '../../types/index.ts'
import { failureResult, messageOf, successResult } from '../../utils/index.ts'
import { parseMemoryOverviewPath, parseMemoryPath } from '../paths.ts'
import { readMemory } from '../read/index.ts'

/** Lists immediate child folders and leaf summaries under a folder path. */
export async function overviewMemory(
  root: string,
  path?: string,
): Promise<MemoryResult<MemoryOverview>> {
  const segments = parseMemoryOverviewPath(path)
  if (segments === undefined) {
    return failureResult<MemoryOverview>(
      MEMORY_CODE.INVALID_PATH,
      `invalid overview path: ${path ?? ''}`,
    )
  }
  const overviewPath = segments.join('/')
  let entries
  try {
    entries = await readdir(join(root, ...segments), { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return successResult({ path: overviewPath, folders: [], leaves: [] })
    }
    return failureResult<MemoryOverview>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
  const folders: MemoryOverviewFolder[] = []
  const leaves: MemoryOverviewLeaf[] = []
  for (const entry of entries) {
    if (entry.isSymbolicLink()) {
      continue
    }
    if (entry.isDirectory()) {
      if (!MEMORY_SLUG.test(entry.name)) {
        continue
      }
      if (segments.length === 2 && !(MEMORY_KINDS as readonly string[]).includes(entry.name)) {
        continue
      }
      folders.push({
        path: [...segments, entry.name].join('/'),
        name: entry.name,
      })
      continue
    }
    if (!entry.isFile() || !entry.name.endsWith(MEMORY_RECORD_EXTENSION)) {
      continue
    }
    const relativePath = [...segments, entry.name].join('/')
    const pathInfo = parseMemoryPath(relativePath)
    if (pathInfo === undefined) {
      continue
    }
    const leafResult = await readMemory(root, relativePath)
    if (!leafResult.success) {
      continue
    }
    leaves.push({
      path: pathInfo.path,
      name: pathInfo.leaf,
      kind: leafResult.data.kind,
      status: leafResult.data.status,
      archive: leafResult.data.archive,
    })
  }
  folders.sort((left, right) => left.name.localeCompare(right.name))
  leaves.sort((left, right) => left.path.localeCompare(right.path))
  return successResult({ path: overviewPath, folders, leaves })
}
