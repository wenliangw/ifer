import type {
  Memory,
  MemorySplitChild,
  MemoryUpdateInput,
  MemoryWriteInput,
} from './memory.ts'
import type { MemoryResult } from './result.ts'
import type { MemorySource } from './source.ts'
import type { MemoryKind, MemoryStatus } from './values.ts'

/** Names of model-facing memory tools. */
export type MemoryToolName =
  | 'memory_ls'
  | 'memory_read'
  | 'memory_search'
  | 'memory_write'
  | 'memory_update'
  | 'memory_split'

/** One model-facing memory tool definition. */
export interface MemoryToolDefinition {
  readonly name: MemoryToolName
  readonly description: string
  /** JSON Schema describing the tool arguments. */
  readonly parameters: Readonly<Record<string, unknown>>
}

/** Result of one memory tool execution. */
export type MemoryToolResult = MemoryResult<unknown>

/** Options for a scope-bound memory toolset. */
export interface MemoryToolsetOptions {
  readonly memory: Memory
  /** Scenario the tools may operate in. */
  readonly scenario: string
  /** Optional folder prefix under the scenario; further narrows every tool. */
  readonly prefix?: string
  /** Source attached to new leaves; required when write tools are enabled. */
  readonly source?: MemorySource
  /** Expose write/update/split tools; defaults to false (read-only). */
  readonly allowWrite?: boolean
}

/** Model-facing memory tools bound to one scope and permission set. */
export interface MemoryToolset {
  definitions(): readonly MemoryToolDefinition[]
  execute(name: string, argumentsText: string): Promise<MemoryToolResult>
}

/** Parsed arguments for `memory_ls`. */
export interface MemoryLsToolArguments {
  readonly path?: string
}

/** Parsed arguments for `memory_read`. */
export interface MemoryReadToolArguments {
  readonly path: string
}

/** Parsed arguments for `memory_search`. */
export interface MemorySearchToolArguments {
  readonly query: string
  readonly kinds?: readonly MemoryKind[]
  readonly statuses?: readonly MemoryStatus[]
  readonly caseSensitive?: boolean
  readonly limit?: number
}

/** Parsed arguments for `memory_write`. */
export interface MemoryWriteToolArguments {
  readonly path: string
  readonly input: MemoryWriteInput
}

/** Parsed arguments for `memory_update`. */
export interface MemoryUpdateToolArguments {
  readonly path: string
  readonly expectedFingerprint: string
  readonly patch: MemoryUpdateInput
}

/** Parsed arguments for `memory_split`. */
export interface MemorySplitToolArguments {
  readonly path: string
  readonly expectedFingerprint: string
  readonly children: readonly MemorySplitChild[]
}
