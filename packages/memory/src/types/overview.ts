import type { MemoryKind, MemoryStatus } from './values.ts'

/** One immediate child folder in a memory overview. */
export interface MemoryOverviewFolder {
  readonly path: string
  readonly name: string
}

/** One immediate child leaf summary in a memory overview; body is omitted. */
export interface MemoryOverviewLeaf {
  readonly path: string
  readonly name: string
  readonly kind: MemoryKind
  readonly status: MemoryStatus
  readonly archive: boolean
}

/** One directory level of the memory tree, without recursive leaves or bodies. */
export interface MemoryOverview {
  readonly path: string
  readonly folders: readonly MemoryOverviewFolder[]
  readonly leaves: readonly MemoryOverviewLeaf[]
}
