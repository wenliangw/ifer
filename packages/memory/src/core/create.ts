import type { Memory, MemoryOptions } from '../types/index.ts'
import { checkMemory } from './check/index.ts'
import { listMemory } from './list/index.ts'
import { resolveMemoryRoot } from './paths.ts'
import { readMemory } from './read/index.ts'

/** Creates a read-only view over a file-backed memory tree. */
export function createMemory(options: MemoryOptions): Memory {
  const root = resolveMemoryRoot(options.root)
  return {
    read: (path) => readMemory(root, path),
    list: () => listMemory(root),
    check: () => checkMemory(root),
  }
}
