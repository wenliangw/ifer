import { MEMORY_CODE } from '../../constants/index.ts'
import type { MemoryLeaf, MemoryResult } from '../../types/index.ts'
import { failureResult, messageOf, successResult } from '../../utils/index.ts'
import { scanMemoryFiles } from '../paths.ts'
import { readMemory } from '../read/index.ts'

/** Lists every valid leaf, sorted by path; invalid leaves are skipped. */
export async function listMemory(root: string): Promise<MemoryResult<readonly MemoryLeaf[]>> {
  try {
    const paths = await scanMemoryFiles(root)
    const leaves: MemoryLeaf[] = []
    for (const path of paths) {
      const result = await readMemory(root, path)
      if (result.success) {
        leaves.push(result.data)
      }
    }
    leaves.sort((left, right) => left.path.localeCompare(right.path))
    return successResult(leaves)
  } catch (error) {
    return failureResult<readonly MemoryLeaf[]>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
}
