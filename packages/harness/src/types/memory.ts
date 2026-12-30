import type {
  MemoryPipeline,
  MemoryPipelineInput,
  MemoryPipelineOutcome,
  MemoryPipelineResult,
} from '@ifer-ai/memory-pipeline'
import type { Session } from '@ifer-ai/runtime'

/** Optional memory-pipeline wiring for a harness. */
export interface HarnessMemoryOptions {
  readonly pipeline: MemoryPipeline
  readonly scenario: string
}

/** One explicit memory candidate, anchored to a completed session turn. */
export interface HarnessMemoryInput {
  readonly session: Session
  readonly turnId: string
  readonly candidate: string
  /** Optional evidence override; defaults to the final response event of the turn. */
  readonly evidence?: string
}

/** Pipeline outcome plus the session source anchors used for curation. */
export type HarnessMemoryOutcome = MemoryPipelineOutcome & {
  readonly source: MemoryPipelineInput['source']
}

/** Result of one harness memory-curation operation. */
export type HarnessMemoryResult = MemoryPipelineResult<HarnessMemoryOutcome>
