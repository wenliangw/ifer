/**
 * @ifer-ai/memory — file-backed memory tree.
 *
 * A leaf is one Markdown file at `scenarios/<scenario>/<kind>/<area...>.md`; the path is
 * its identity, and scenario/kind are derived from that path. Folders are pure scope
 * containers. This package exposes ls, read, list, check, search, route, write,
 * update and split, plus scope-bound model-facing memory tools; the dedicated memory
 * pipeline lives in `@ifer-ai/memory-pipeline`.
 */

export {
  MEMORY_CODE,
  MEMORY_ENFORCEMENTS,
  MEMORY_KINDS,
  MEMORY_READ_TOOL_NAMES,
  MEMORY_TOOL_DEFINITIONS,
  MEMORY_TOOL_NAMES,
  MEMORY_WRITE_TOOL_NAMES,
} from './constants/index.ts'
export { createMemory, createMemoryToolset } from './core/index.ts'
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
  MemoryToolDefinition,
  MemoryToolName,
  MemoryToolResult,
  MemoryToolset,
  MemoryToolsetOptions,
  MemoryUpdateInput,
  MemoryUpdateOptions,
  MemoryWriteInput,
} from './types/index.ts'
