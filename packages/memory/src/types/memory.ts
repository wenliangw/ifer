import type { MemoryIssue } from './issue.ts'
import type { MemoryLeaf } from './leaf.ts'
import type { MemoryResult } from './result.ts'

/** Options for `createMemory`. */
export interface MemoryOptions {
  /** Absolute existing memory root; `scenarios/` lives directly under it. */
  readonly root: string
}

/** Read-only view of the file-backed memory tree. */
export interface Memory {
  /** Reads one leaf by its tree path. */
  read(path: string): Promise<MemoryResult<MemoryLeaf>>
  /** Lists every valid leaf, sorted by path. */
  list(): Promise<MemoryResult<readonly MemoryLeaf[]>>
  /** Reports invalid paths and leaf files without throwing. */
  check(): Promise<readonly MemoryIssue[]>
}
