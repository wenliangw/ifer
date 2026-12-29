import type { MEMORY_PIPELINE_CODE } from '../constants/index.ts'

/** A stable code carried by a memory-pipeline result. */
export type MemoryPipelineCode = (typeof MEMORY_PIPELINE_CODE)[keyof typeof MEMORY_PIPELINE_CODE]
