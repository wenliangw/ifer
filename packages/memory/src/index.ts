/**
 * @ifer-ai/memory — file-backed prose memory.
 *
 * One memory is one Markdown file with YAML frontmatter; the memory root is the source of
 * truth. This package provides record validation, file store operations, literal file
 * search and deterministic routing. It has no database, no session log, no embeddings and
 * no MCP surface.
 */

export { MEMORY_CODE } from './constants/index.ts'
export { createMemory } from './core/index.ts'
export { createMemoryTree } from './tree/index.ts'
export type {
  Memory,
  MemoryApplies,
  MemoryAuthor,
  MemoryCode,
  MemoryEnforcement,
  MemoryIssue,
  MemoryKind,
  MemoryLeaf,
  MemoryListFilter,
  MemoryLocation,
  MemoryOptions,
  MemoryPatch,
  MemoryPatchOptions,
  MemoryRecord,
  MemoryResult,
  MemoryRouteInput,
  MemoryScanResult,
  MemoryScope,
  MemorySearchOptions,
  MemorySource,
  MemoryStatus,
  MemoryTree,
  MemoryTreeOptions,
  MemoryWriteInput,
} from './types/index.ts'
