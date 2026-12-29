import type {
  MEMORY_AUTHORS,
  MEMORY_ENFORCEMENTS,
  MEMORY_KINDS,
  MEMORY_STATUSES,
} from '../constants/index.ts'

/** Kind of a leaf record; `wiki` describes facts. */
export type MemoryKind = (typeof MEMORY_KINDS)[number]

/** Lifecycle status of a leaf record. */
export type MemoryStatus = (typeof MEMORY_STATUSES)[number]

/** Who authored a leaf record. */
export type MemoryAuthor = (typeof MEMORY_AUTHORS)[number]

/** How strongly a leaf should be enforced when routed into a node. */
export type MemoryEnforcement = (typeof MEMORY_ENFORCEMENTS)[number]
