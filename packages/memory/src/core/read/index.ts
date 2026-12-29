import { readFile } from 'node:fs/promises'
import { MEMORY_CODE } from '../../constants/index.ts'
import type { MemoryLeaf, MemoryResult } from '../../types/index.ts'
import { failureResult, messageOf, successResult } from '../../utils/index.ts'
import { parseMemoryFile } from '../format.ts'
import { memoryAbsolutePath, parseMemoryPath } from '../paths.ts'

/** Reads and parses one leaf by its tree path. */
export async function readMemory(root: string, path: string): Promise<MemoryResult<MemoryLeaf>> {
  const pathInfo = parseMemoryPath(path)
  if (pathInfo === undefined) {
    return failureResult<MemoryLeaf>(MEMORY_CODE.INVALID_PATH, `invalid memory path: ${path}`)
  }
  let text: string
  try {
    text = await readFile(memoryAbsolutePath(root, path), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return failureResult<MemoryLeaf>(MEMORY_CODE.NOT_FOUND, `memory ${path} was not found`)
    }
    return failureResult<MemoryLeaf>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
  const parsed = parseMemoryFile(text, pathInfo)
  if (!parsed.ok) {
    return failureResult<MemoryLeaf>(MEMORY_CODE.INVALID_RECORD, parsed.reason)
  }
  return successResult(parsed.leaf)
}
