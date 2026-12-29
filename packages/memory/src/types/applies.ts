import type { MemoryEnforcement } from './values.ts'

/** Machine-readable filters carried by a leaf record. */
export interface MemoryApplies {
  /** Scenarios in which the leaf may be routed. */
  readonly scenarios?: readonly string[]
  /** Node kinds that may receive the leaf. */
  readonly nodes?: readonly string[]
  /** Tags that narrow routing; a node carrying any of them matches. */
  readonly tags?: readonly string[]
  /** Strength of the leaf when it is routed into a node. */
  readonly enforcement?: MemoryEnforcement
}
