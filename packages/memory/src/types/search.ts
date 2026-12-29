import type { MemoryKind, MemoryStatus } from './values.ts'

/** Options for literal, scope-aware memory search. */
export interface MemorySearchOptions {
  /** Scenario to search in; required so search never leaves the current scope. */
  readonly scenario: string
  /** Optional folder prefix under the memory root, e.g. `scenarios/code/taste`. */
  readonly prefix?: string
  /** Optional kind filter. */
  readonly kinds?: readonly MemoryKind[]
  /** Optional status filter. */
  readonly statuses?: readonly MemoryStatus[]
  /** Match case when true; default is case-insensitive. */
  readonly caseSensitive?: boolean
  /** Maximum number of matches; omitted means all matches. */
  readonly limit?: number
}
