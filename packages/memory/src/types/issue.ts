/** One problem found while checking a memory tree. */
export interface MemoryIssue {
  /** Path relative to the memory root. */
  readonly path: string
  /** Human-readable reason the leaf or path is invalid. */
  readonly reason: string
}
