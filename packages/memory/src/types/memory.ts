import type { MemoryApplies } from './applies.ts'
import type { MemoryIssue } from './issue.ts'
import type { MemoryLeaf } from './leaf.ts'
import type { MemoryOverview } from './overview.ts'
import type { MemoryResult } from './result.ts'
import type { MemoryRouteInput } from './route.ts'
import type { MemorySearchOptions } from './search.ts'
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

/** One child of a split; omitted metadata is inherited from the parent leaf. */
export interface MemorySplitChild {
  /** Slug of the child leaf file under the parent stem folder. */
  readonly slug: string
  readonly input: MemoryWriteInput
}

/** Options for `split`; the expected fingerprint must match the current file. */
export interface MemorySplitOptions {
  readonly expectedFingerprint: string
}

/** Read/write view of the file-backed memory tree. */
export interface Memory {
  /** Reads one leaf by its tree path. */
  read(path: string): Promise<MemoryResult<MemoryLeaf>>
  /** Lists every valid leaf, or only leaves under an optional folder prefix, sorted by path. */
  list(prefix?: string): Promise<MemoryResult<readonly MemoryLeaf[]>>
  /** Reports invalid paths and leaf files without throwing. */
  check(): Promise<readonly MemoryIssue[]>
  /** Lists immediate child folders and leaf summaries under an optional folder path. */
  overview(path?: string): Promise<MemoryResult<MemoryOverview>>
  /** Literal search over path description, body, and `when`, scoped to one scenario. */
  search(
    query: string,
    options: MemorySearchOptions,
  ): Promise<MemoryResult<readonly MemoryLeaf[]>>
  /** Deterministically routes active leaves for a node kind and tags. */
  route(input: MemoryRouteInput): Promise<MemoryResult<readonly MemoryLeaf[]>>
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
  /**
   * Evolves a leaf into a folder of smaller leaves. The old leaf file is removed; children
   * are written under `<parent stem>/<child slug>.md` and inherit unspecified metadata.
   */
  split(
    path: string,
    children: readonly MemorySplitChild[],
    options: MemorySplitOptions,
  ): Promise<MemoryResult<readonly MemoryLeaf[]>>
}
