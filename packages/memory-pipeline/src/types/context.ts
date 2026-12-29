import type { MemoryLeaf } from '@ifer-ai/memory'

/** Local memory context around the draft's target path. */
export interface MemoryLocalTree {
  /** Target leaf path derived from the draft. */
  readonly targetPath: string
  /** Folder path that would replace the leaf if it were split. */
  readonly targetFolder: string
  /** Existing target leaf, when present. */
  readonly leaf?: MemoryLeaf
  /** Leaves under `targetFolder`, when that folder already exists. */
  readonly children: readonly MemoryLeaf[]
}
