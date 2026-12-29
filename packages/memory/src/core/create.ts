import type { Memory, MemoryOptions } from '../types/index.ts'
import { resolveMemoryRoot } from './paths.ts'
import { routeMemory } from './route.ts'
import { searchMemory } from './search.ts'
import {
  checkMemory,
  listMemory,
  patchMemory,
  readMemory,
  writeMemory,
} from './store.ts'

/** Creates the file-backed prose memory surface over one existing directory. */
export function createMemory(options: MemoryOptions): Memory {
  const root = resolveMemoryRoot(options.root)
  return {
    read: (id) => readMemory(root, id),
    list: (filter) => listMemory(root, filter),
    write: (input) => writeMemory(root, input),
    patch: (id, patch, patchOptions) => patchMemory(root, id, patch, patchOptions),
    search: (query, searchOptions) => searchMemory(root, query, searchOptions),
    route: (input) => routeMemory(root, input),
    check: () => checkMemory(root),
  }
}
