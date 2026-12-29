import type { MemoryPipeline, MemoryPipelineOptions } from '../types/index.ts'
import { processCandidate } from './process/index.ts'

/** Creates the dedicated memory pipeline over injected memory, skills, and model clients. */
export function createMemoryPipeline(options: MemoryPipelineOptions): MemoryPipeline {
  return {
    process: (input) => processCandidate(options, input),
  }
}
