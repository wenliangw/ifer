/**
 * @ifer-ai/memory — file-backed memory tree.
 *
 * A leaf is one Markdown file at `scenarios/<scenario>/<kind>/<area...>.md`; the path is
 * its identity, and scenario/kind are derived from that path. Folders are pure scope
 * containers. This package currently exposes a read-only tree; write, split and the
 * memory pipeline come in later slices.
 */

export { MEMORY_CODE } from './constants/index.ts'
export { createMemoryTree } from './core/index.ts'
export type {
  MemoryApplies,
  MemoryAuthor,
  MemoryCode,
  MemoryEnforcement,
  MemoryIssue,
  MemoryKind,
  MemoryLeaf,
  MemoryResult,
  MemorySource,
  MemoryStatus,
  MemoryTree,
  MemoryTreeOptions,
} from './types/index.ts'
