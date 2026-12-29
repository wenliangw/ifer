import type { MemoryIssue } from '../../types/index.ts'
import { messageOf } from '../../utils/index.ts'
import { scanMemoryFiles } from '../paths.ts'
import { readMemory } from '../read/index.ts'

/** Reports invalid paths and leaf files without throwing. */
export async function checkMemory(root: string): Promise<readonly MemoryIssue[]> {
  try {
    const paths = await scanMemoryFiles(root)
    const issues: MemoryIssue[] = []
    for (const path of paths) {
      const result = await readMemory(root, path)
      if (!result.success) {
        issues.push({ path, reason: result.reason ?? result.code })
      }
    }
    return issues
  } catch (error) {
    return [{ path: '', reason: messageOf(error) }]
  }
}
