import type { LogResult } from '@ifer-ai/logger/types'
import type {
  MEMORY_AUTHORS,
  MEMORY_CODE,
  MEMORY_ENFORCEMENTS,
  MEMORY_KINDS,
  MEMORY_STATUSES,
} from '../constants/index.ts'

export type MemoryKind = (typeof MEMORY_KINDS)[number]
export type MemoryStatus = (typeof MEMORY_STATUSES)[number]
export type MemoryAuthor = (typeof MEMORY_AUTHORS)[number]
export type MemoryEnforcement = (typeof MEMORY_ENFORCEMENTS)[number]
export type MemoryCode = (typeof MEMORY_CODE)[keyof typeof MEMORY_CODE]

/** Machine-readable filters carried by a leaf record. */
export interface MemoryApplies {
  readonly scenarios?: readonly string[]
  readonly nodes?: readonly string[]
  readonly tags?: readonly string[]
  readonly enforcement?: MemoryEnforcement
}

/** Provenance anchors for a leaf. */
export interface MemorySource {
  readonly thread?: string
  readonly node?: string
  readonly evidence?: string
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

export type MemoryLeafParseResult =
  | { readonly ok: true; readonly leaf: MemoryLeaf }
  | { readonly ok: false; readonly reason: string }

export interface MemoryIssue {
  /** Path relative to the memory root. */
  readonly path: string
  readonly reason: string
}

export interface MemoryTreeOptions {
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

/** Read-only view of the file-backed memory tree. */
export interface MemoryTree {
  read(path: string): Promise<MemoryResult<MemoryLeaf>>
  list(): Promise<MemoryResult<readonly MemoryLeaf[]>>
  check(): Promise<readonly MemoryIssue[]>
}
