import { MEMORY_CODE } from '../../constants/index.ts'
import type { MemoryLeaf, MemoryResult } from '../../types/index.ts'
import { buildFailureResult, messageOf, buildSuccessResult } from '../../utils/index.ts'
import { parseMemoryPrefix, scanMemoryFiles } from '../paths.ts'
import { readMemory } from '../read/index.ts'

/** Lists valid leaves, optionally under a folder prefix, sorted by path. */
export async function listMemory(
  root: string,
  prefix?: string,
): Promise<MemoryResult<readonly MemoryLeaf[]>> {
  let segments: readonly string[] | undefined
  if (prefix !== undefined) {
    segments = parseMemoryPrefix(prefix)
    if (segments === undefined) {
      return buildFailureResult<readonly MemoryLeaf[]>(
        MEMORY_CODE.INVALID_PATH,
        `invalid memory prefix: ${prefix}`,
      )
    }
  }
  try {
    const paths = await scanMemoryFiles(root, segments)
    const leaves: MemoryLeaf[] = []
    for (const path of paths) {
      const result = await readMemory(root, path)
      if (result.success) {
        leaves.push(result.data)
      }
    }
    leaves.sort((left, right) => left.path.localeCompare(right.path))
    return buildSuccessResult(leaves)
  } catch (error) {
    return buildFailureResult<readonly MemoryLeaf[]>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
}
