import type { MemoryApplies } from './applies.ts'
import type { MemoryIssue } from './issue.ts'
import type { MemoryLeaf } from './leaf.ts'
import type { MemoryResult } from './result.ts'
import type { MemorySource } from './source.ts'
import type { MemoryAuthor, MemoryStatus } from './values.ts'

/** Options for `createMemory`. */
export interface MemoryOptions {
  /** Absolute existing memory root; `scenarios/` lives directly under it. */
  readonly root: string
}

/** Fields accepted when creating a leaf; metadata like `created` is filled by the store. */
export interface MemoryWriteInput {
  readonly when?: readonly string[]
  readonly applies?: MemoryApplies
  readonly status?: MemoryStatus
  readonly archive?: boolean
  readonly author?: MemoryAuthor
  readonly supersedes?: string
  readonly source?: MemorySource
  readonly body: string
}

/** Partial fields accepted when updating a leaf; omitted fields are preserved. */
export type MemoryUpdateInput = Partial<MemoryWriteInput>

/** Options for `update`; the expected fingerprint must match the current file. */
export interface MemoryUpdateOptions {
  readonly expectedFingerprint: string
}

/** Read/write view of the file-backed memory tree. */
export interface Memory {
  /** Reads one leaf by its tree path. */
  read(path: string): Promise<MemoryResult<MemoryLeaf>>
  /** Lists every valid leaf, sorted by path. */
  list(): Promise<MemoryResult<readonly MemoryLeaf[]>>
  /** Reports invalid paths and leaf files without throwing. */
  check(): Promise<readonly MemoryIssue[]>
  /** Creates a new leaf at `path`; missing parent folders are created. */
  write(path: string, input: MemoryWriteInput): Promise<MemoryResult<MemoryLeaf>>
  /**
   * Patches an existing leaf at `path`. The expected fingerprint must match the current
   * file, otherwise the call fails with `MEMORY_CONFLICT`.
   */
  update(
    path: string,
    input: MemoryUpdateInput,
    options: MemoryUpdateOptions,
  ): Promise<MemoryResult<MemoryLeaf>>
}
