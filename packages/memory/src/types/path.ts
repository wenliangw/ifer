import type { MemoryKind } from './values.ts'

/** Parsed path information for one leaf in the memory tree. */
export interface MemoryPathInfo {
  /** File path relative to the memory root, including `.md`. */
  readonly path: string
  /** Scenario segment derived from the path. */
  readonly scenario: string
  /** Kind segment derived from the path. */
  readonly kind: MemoryKind
  /** Folder segments after the kind; scope narrows as paths deepen. */
  readonly area: readonly string[]
  /** Leaf file name without the `.md` extension. */
  readonly leaf: string
}
