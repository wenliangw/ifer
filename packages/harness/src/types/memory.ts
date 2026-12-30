import type {
  Memory,
  MemoryLeaf,
  MemoryResult,
  MemoryRouteInput,
} from '@ifer-ai/memory'
import type {
  MemoryPipeline,
  MemoryPipelineInput,
  MemoryPipelineOutcome,
  MemoryPipelineResult,
} from '@ifer-ai/memory-pipeline'
import type { Session } from '@ifer-ai/runtime'

/** Optional memory wiring for a harness. */
export interface HarnessMemoryOptions {
  readonly store: Memory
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

/** Route criteria for producing memory-context candidates. */
export interface HarnessRouteMemoryInput {
  readonly node: MemoryRouteInput['node']
  readonly prefix?: string
}

/** Candidate leaves returned by `routeMemory`; no budget or injection is applied. */
export type HarnessRouteMemoryResult = MemoryResult<readonly MemoryLeaf[]>
