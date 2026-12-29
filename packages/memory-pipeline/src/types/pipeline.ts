import type { LLM } from '@ifer-ai/llm'
import type { Memory, MemoryLeaf, MemorySource } from '@ifer-ai/memory'
import type { Skills } from '@ifer-ai/skills'
import type { MemoryPipelineResult } from './result.ts'

/** Actions the memory pipeline can report. */
export type MemoryPipelineAction = 'skip' | 'write' | 'update' | 'split'

/** Only the streaming surface of an `@ifer-ai/llm` client is needed. */
export type MemoryPipelineModel = Pick<LLM, 'stream'>

/** Dependencies and configuration for `createMemoryPipeline`. */
export interface MemoryPipelineOptions {
  readonly memory: Memory
  readonly skills: Skills
  readonly llm: MemoryPipelineModel
  /** Skill name; defaults to the built-in `memory-curator`. */
  readonly skillName?: string
}

/** One memory candidate submitted to the dedicated pipeline. */
export interface MemoryPipelineInput {
  readonly scenario: string
  readonly candidate: string
  readonly source: MemorySource
}

/** Outcome of one pipeline run. */
export interface MemoryPipelineOutcome {
  readonly action: MemoryPipelineAction
  readonly reason: string
  readonly leaves: readonly MemoryLeaf[]
}

/** Dedicated memory pipeline: candidate in, persisted memory (or skip) out. */
export interface MemoryPipeline {
  process(input: MemoryPipelineInput): Promise<MemoryPipelineResult<MemoryPipelineOutcome>>
}
