/** Provenance anchors for a leaf. */
export interface MemorySource {
  /** Thread that produced the leaf. */
  readonly thread?: string
  /** Node that produced the leaf. */
  readonly node?: string
  /** Evidence reference, such as a file path or citation. */
  readonly evidence?: string
}
