import type { MemoryApplies } from './applies.ts'
import type { MemorySource } from './source.ts'
import type { MemoryAuthor, MemoryKind, MemoryStatus } from './values.ts'

/**
 * One leaf memory record. `path` is the identity; `scenario` and `kind` are derived from
 * the path and are not stored in frontmatter.
 */
export interface MemoryLeaf {
  /** File path relative to the memory root, including `.md`. */
  readonly path: string
  /** Scenario derived from the path. */
  readonly scenario: string
  /** Kind derived from the path. */
  readonly kind: MemoryKind
  /** Free-form conditions for when the leaf is relevant. */
  readonly when: readonly string[]
  /** Machine-readable filters used by routing. */
  readonly applies: MemoryApplies
  /** Lifecycle status of the leaf. */
  readonly status: MemoryStatus
  /** Whether the leaf is archived and should be excluded from routing. */
  readonly archive: boolean
  /** Who authored the leaf. */
  readonly author: MemoryAuthor
  /** Creation timestamp, normally ISO 8601. */
  readonly created: string
  /** Last-update timestamp, normally ISO 8601. */
  readonly updated: string
  /** Optimistic concurrency revision of the file. */
  readonly revision: number
  /** Optional path of an older leaf that this leaf supersedes. */
  readonly supersedes?: string
  /** Optional provenance anchors. */
  readonly source?: MemorySource
  /** Markdown body after the frontmatter. */
  readonly body: string
  /** SHA-256 of the complete file contents. */
  readonly fingerprint: string
  /** Unknown top-level frontmatter fields, preserved for round-trips. */
  readonly extra?: Readonly<Record<string, unknown>>
}

/** Result of parsing one leaf file against a validated path. */
export type MemoryParseResult =
  | { readonly ok: true; readonly leaf: MemoryLeaf }
  | { readonly ok: false; readonly reason: string }
