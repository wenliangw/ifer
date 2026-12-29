/**
 * @ifer-ai/memory-pipeline — dedicated memory curation pipeline.
 *
 * The pipeline loads the memory-curator skill and rules from `@ifer-ai/skills`, offers
 * scope-bound memory tools to the model, runs a tool-calling loop, and persists memory
 * through `@ifer-ai/memory`.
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
