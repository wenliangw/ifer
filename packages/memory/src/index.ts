/**
 * @ifer-ai/memory — file-backed memory tree.
 *
 * A leaf is one Markdown file at `scenarios/<scenario>/<kind>/<area...>.md`; the path is
 * its identity, and scenario/kind are derived from that path. Folders are pure scope
 * containers. This package exposes overview, read, list, check, search, route, write,
 * update and split; the dedicated memory pipeline lives in `@ifer-ai/memory-pipeline`.
 */

export {
  MEMORY_CODE,
  MEMORY_ENFORCEMENTS,
  MEMORY_KINDS,
} from './constants/index.ts'
export { createMemory } from './core/index.ts'
export type {
  Memory,
  MemoryApplies,
  MemoryAuthor,
  MemoryCode,
  MemoryEnforcement,
  MemoryIssue,
  MemoryKind,
  MemoryLeaf,
  MemoryOptions,
  MemoryOverview,
  MemoryOverviewFolder,
  MemoryOverviewLeaf,
  MemoryResult,
  MemoryRouteInput,
  MemorySearchOptions,
  MemorySource,
  MemorySplitChild,
  MemorySplitOptions,
  MemoryStatus,
  MemoryUpdateInput,
  MemoryUpdateOptions,
  MemoryWriteInput,
} from './types/index.ts'
