import { readFile } from 'node:fs/promises'
import { MEMORY_CODE } from '../../constants/index.ts'
import type { MemoryLeaf, MemoryResult } from '../../types/index.ts'
import { buildFailureResult, messageOf, buildSuccessResult } from '../../utils/index.ts'
import { parseMemoryFile } from '../format.ts'
import { resolveMemoryFilePath, parseMemoryPath } from '../paths.ts'

/** Reads and parses one leaf by its tree path. */
export async function readMemory(root: string, path: string): Promise<MemoryResult<MemoryLeaf>> {
  const pathInfo = parseMemoryPath(path)
  if (pathInfo === undefined) {
    return buildFailureResult<MemoryLeaf>(MEMORY_CODE.INVALID_PATH, `invalid memory path: ${path}`)
  }
  let text: string
  try {
    text = await readFile(resolveMemoryFilePath(root, path), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return buildFailureResult<MemoryLeaf>(MEMORY_CODE.NOT_FOUND, `memory ${path} was not found`)
    }
    return buildFailureResult<MemoryLeaf>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
  const parsed = parseMemoryFile(text, pathInfo)
  if (!parsed.ok) {
    return buildFailureResult<MemoryLeaf>(MEMORY_CODE.INVALID_RECORD, parsed.reason)
  }
  return buildSuccessResult(parsed.leaf)
}
