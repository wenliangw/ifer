/**
 * @ifer-ai/memory-pipeline — dedicated memory curation pipeline.
 *
 * The pipeline loads the memory-curator skill and rules from `@ifer-ai/skills`, asks the
 * model for a semantic draft, reads only the local memory tree, asks for a validated
 * operation plan, and applies that plan through `@ifer-ai/memory`.
 */

export { MEMORY_PIPELINE_CODE } from './constants/index.ts'
export { createMemoryPipeline } from './core/index.ts'
export type {
  MemoryPipeline,
  MemoryPipelineAction,
  MemoryPipelineCode,
  MemoryPipelineInput,
  MemoryPipelineModel,
  MemoryPipelineOptions,
  MemoryPipelineOutcome,
  MemoryPipelineResult,
} from './types/index.ts'
