import type { MemoryToolName } from '../types/index.ts'

/** Read-only memory tool names. */
export const MEMORY_READ_TOOL_NAMES: readonly MemoryToolName[] = [
  'memory_ls',
  'memory_read',
  'memory_search',
]

/** Mutating memory tool names. */
export const MEMORY_WRITE_TOOL_NAMES: readonly MemoryToolName[] = [
  'memory_write',
  'memory_update',
  'memory_split',
]

/** Every model-facing memory tool name. */
export const MEMORY_TOOL_NAMES: readonly MemoryToolName[] = [
  ...MEMORY_READ_TOOL_NAMES,
  ...MEMORY_WRITE_TOOL_NAMES,
]
