import type { LogResult } from '@ifer-ai/logger/types'
import type {
  MEMORY_AUTHORS,
  MEMORY_CODE,
  MEMORY_ENFORCEMENTS,
  MEMORY_KINDS,
  MEMORY_SCOPES,
  MEMORY_STATUSES,
} from '../constants/index.ts'

export type MemoryKind = (typeof MEMORY_KINDS)[number]
export type MemoryScope = (typeof MEMORY_SCOPES)[number]
export type MemoryStatus = (typeof MEMORY_STATUSES)[number]
export type MemoryAuthor = (typeof MEMORY_AUTHORS)[number]
export type MemoryEnforcement = (typeof MEMORY_ENFORCEMENTS)[number]
export type MemoryCode = (typeof MEMORY_CODE)[keyof typeof MEMORY_CODE]

/** Machine-readable filters carried by a prose record. */
export interface MemoryApplies {
  readonly scenarios?: readonly string[]
  readonly nodes?: readonly string[]
  readonly tags?: readonly string[]
  readonly enforcement?: MemoryEnforcement
}

/** Provenance anchors for a memory. */
export interface MemorySource {
  readonly thread?: string
  readonly node?: string
  readonly evidence?: string
}

/** One parsed prose memory, including derived file metadata. */
export interface MemoryRecord {
  readonly id: string
  readonly kind: MemoryKind
  readonly scope: MemoryScope
  readonly scenario: string
  readonly project?: string
  readonly title: string
  readonly when: readonly string[]
  readonly applies: MemoryApplies
  readonly status: MemoryStatus
  readonly archive: boolean
  readonly author: MemoryAuthor
  readonly created: string
  readonly updated: string
  readonly revision: number
  readonly supersedes?: string
  readonly source?: MemorySource
  readonly body: string
  /** Path relative to the memory root, using `/` separators. */
  readonly path: string
  /** SHA-256 of the complete file contents; used as an edit token. */
  readonly fingerprint: string
  /** Unknown top-level frontmatter keys preserved through patches. */
  readonly extra?: Readonly<Record<string, unknown>>
}

/** Input for creating a new memory record. */
export interface MemoryWriteInput {
  readonly id?: string
  readonly kind: MemoryKind
  readonly scope: MemoryScope
  readonly scenario: string
  readonly project?: string
  readonly title: string
  readonly when?: readonly string[]
  readonly applies?: MemoryApplies
  readonly status?: MemoryStatus
  readonly archive?: boolean
  readonly author?: MemoryAuthor
  readonly supersedes?: string
  readonly source?: MemorySource
  readonly body: string
}

/** Fields a patch may change; identity and location fields are immutable. */
export interface MemoryPatch {
  readonly title?: string
  readonly when?: readonly string[]
  readonly applies?: MemoryApplies
  readonly status?: MemoryStatus
  readonly archive?: boolean
  readonly supersedes?: string
  readonly source?: MemorySource
  readonly body?: string
}

/** Optimistic-lock expectations for a patch. */
export interface MemoryPatchOptions {
  readonly expectedFingerprint: string
  readonly expectedRevision?: number
}

export interface MemoryListFilter {
  readonly kind?: MemoryKind
  readonly scope?: MemoryScope
  readonly scenario?: string
  readonly project?: string
  readonly status?: MemoryStatus
  readonly archive?: boolean
}

export interface MemorySearchOptions {
  readonly caseSensitive?: boolean
  readonly kinds?: readonly MemoryKind[]
  readonly statuses?: readonly MemoryStatus[]
  readonly limit?: number
}

export interface MemoryRouteInput {
  readonly scenario: string
  readonly node: {
    readonly kind: string
    readonly tags?: readonly string[]
  }
}

export interface MemoryIssue {
  /** Path relative to the memory root. */
  readonly path: string
  readonly reason: string
}

/** Fields that determine where a prose record lives. */
export interface MemoryLocation {
  readonly scenario: string
  readonly scope: MemoryScope
  readonly project?: string
  readonly kind: MemoryKind
  readonly id: string
}

/** Result of scanning all record files under one memory root. */
export interface MemoryScanResult {
  readonly records: readonly MemoryRecord[]
  readonly issues: readonly MemoryIssue[]
}

export interface MemoryOptions {
  /** Absolute existing memory root; `scenarios/` lives directly under it. */
  readonly root: string
}

export type MemoryResult<T> =
  | (LogResult & {
      readonly success: true
      readonly data: T
      readonly code: MemoryCode
    })
  | (LogResult & {
      readonly success: false
      readonly data: null
      readonly code: MemoryCode
    })

/** File-backed prose memory over one root. No database, no session log. */
export interface Memory {
  read(id: string): Promise<MemoryResult<MemoryRecord>>
  list(filter?: MemoryListFilter): Promise<MemoryResult<readonly MemoryRecord[]>>
  write(input: MemoryWriteInput): Promise<MemoryResult<MemoryRecord>>
  patch(
    id: string,
    patch: MemoryPatch,
    options: MemoryPatchOptions,
  ): Promise<MemoryResult<MemoryRecord>>
  search(query: string, options?: MemorySearchOptions): Promise<MemoryResult<readonly MemoryRecord[]>>
  route(input: MemoryRouteInput): Promise<MemoryResult<readonly MemoryRecord[]>>
  /** Returns problems found while scanning files; valid records are still usable. */
  check(): Promise<readonly MemoryIssue[]>
}

/** Parsed path information for one leaf in the memory tree. */
export interface MemoryPathInfo {
  readonly path: string
  readonly scenario: string
  readonly kind: MemoryKind
  readonly area: readonly string[]
  readonly leaf: string
}

/** One leaf memory record; its path is its identity. */
export interface MemoryLeaf {
  readonly path: string
  readonly scenario: string
  readonly kind: MemoryKind
  readonly when: readonly string[]
  readonly applies: MemoryApplies
  readonly status: MemoryStatus
  readonly archive: boolean
  readonly author: MemoryAuthor
  readonly created: string
  readonly updated: string
  readonly revision: number
  readonly supersedes?: string
  readonly source?: MemorySource
  readonly body: string
  readonly fingerprint: string
  readonly extra?: Readonly<Record<string, unknown>>
}

export interface MemoryTreeOptions {
  /** Absolute existing memory root; `scenarios/` lives directly under it. */
  readonly root: string
}

/** Read-only pointer into the memory tree. */
export interface MemoryTree {
  read(path: string): Promise<MemoryResult<MemoryLeaf>>
  list(): Promise<MemoryResult<readonly MemoryLeaf[]>>
  check(): Promise<readonly MemoryIssue[]>
}

export type MemoryLeafParseResult =
  | { readonly ok: true; readonly leaf: MemoryLeaf }
  | { readonly ok: false; readonly reason: string }
