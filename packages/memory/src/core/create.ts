import type { Memory, MemoryOptions } from '../types/index.ts'
import { checkMemory } from './check/index.ts'
import { listMemory } from './list/index.ts'
import { overviewMemory } from './overview/index.ts'
import { resolveMemoryRoot } from './paths.ts'
import { readMemory } from './read/index.ts'
import { routeMemory } from './route/index.ts'
import { searchMemory } from './search/index.ts'
import { splitMemory } from './split/index.ts'
import { updateMemory } from './update/index.ts'
import { writeMemory } from './write/index.ts'

/** Creates a view over a file-backed memory tree. */
export function createMemory(options: MemoryOptions): Memory {
  const root = resolveMemoryRoot(options.root)
  return {
    read: (path) => readMemory(root, path),
    list: (prefix) => listMemory(root, prefix),
    check: () => checkMemory(root),
    overview: (path) => overviewMemory(root, path),
    search: (query, searchOptions) => searchMemory(root, query, searchOptions),
    route: (routeInput) => routeMemory(root, routeInput),
    write: (path, input) => writeMemory(root, path, input),
    update: (path, input, updateOptions) => updateMemory(root, path, input, updateOptions),
    split: (path, children, splitOptions) => splitMemory(root, path, children, splitOptions),
  }
}
