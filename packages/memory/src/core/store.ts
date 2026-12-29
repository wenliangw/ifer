import { readFile } from 'node:fs/promises'
import { MEMORY_CODE } from '../constants/index.ts'
import type { MemoryIssue, MemoryLeaf, MemoryResult } from '../types/index.ts'
import { failureResult, messageOf, successResult } from '../utils/index.ts'
import { parseLeafFile } from './format.ts'
import { leafAbsolutePath, parseMemoryPath, scanLeafFiles } from './paths.ts'

export async function readLeaf(
  root: string,
  path: string,
): Promise<MemoryResult<MemoryLeaf>> {
  const pathInfo = parseMemoryPath(path)
  if (pathInfo === undefined) {
    return failureResult<MemoryLeaf>(MEMORY_CODE.INVALID_PATH, `invalid memory path: ${path}`)
  }
  let text: string
  try {
    text = await readFile(leafAbsolutePath(root, path), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return failureResult<MemoryLeaf>(MEMORY_CODE.NOT_FOUND, `memory ${path} was not found`)
    }
    return failureResult<MemoryLeaf>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
  const parsed = parseLeafFile(text, pathInfo)
  if (!parsed.ok) {
    return failureResult<MemoryLeaf>(MEMORY_CODE.INVALID_RECORD, parsed.reason)
  }
  return successResult(parsed.leaf)
}

export async function listLeaves(root: string): Promise<MemoryResult<readonly MemoryLeaf[]>> {
  try {
    const paths = await scanLeafFiles(root)
    const leaves: MemoryLeaf[] = []
    for (const path of paths) {
      const pathInfo = parseMemoryPath(path)
      if (pathInfo === undefined) {
        continue
      }
      let text: string
      try {
        text = await readFile(leafAbsolutePath(root, path), 'utf8')
      } catch {
        continue
      }
      const parsed = parseLeafFile(text, pathInfo)
      if (parsed.ok) {
        leaves.push(parsed.leaf)
      }
    }
    leaves.sort((left, right) => left.path.localeCompare(right.path))
    return successResult(leaves)
  } catch (error) {
    return failureResult<readonly MemoryLeaf[]>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
}

export async function checkLeaves(root: string): Promise<readonly MemoryIssue[]> {
  try {
    const paths = await scanLeafFiles(root)
    const issues: MemoryIssue[] = []
    for (const path of paths) {
      const pathInfo = parseMemoryPath(path)
      if (pathInfo === undefined) {
        issues.push({ path, reason: 'invalid memory path' })
        continue
      }
      let text: string
      try {
        text = await readFile(leafAbsolutePath(root, path), 'utf8')
      } catch (error) {
        issues.push({ path, reason: messageOf(error) })
        continue
      }
      const parsed = parseLeafFile(text, pathInfo)
      if (!parsed.ok) {
        issues.push({ path, reason: parsed.reason })
      }
    }
    return issues
  } catch (error) {
    return [{ path: '', reason: messageOf(error) }]
  }
}
