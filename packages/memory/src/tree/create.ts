import type { MemoryTree, MemoryTreeOptions } from '../types/index.ts'
import { resolveTreeRoot } from './paths.ts'
import { checkLeaves, listLeaves, readLeaf } from './store.ts'

/** Creates a read-only view over a file-backed memory tree. */
export function createMemoryTree(options: MemoryTreeOptions): MemoryTree {
  const root = resolveTreeRoot(options.root)
  return {
    read: (path) => readLeaf(root, path),
    list: () => listLeaves(root),
    check: () => checkLeaves(root),
  }
}
