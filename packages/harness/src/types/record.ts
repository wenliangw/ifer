import type {
  MemoryPipeline,
  MemoryPipelineInput,
  MemoryPipelineOutcome,
  MemoryPipelineResult,
} from '@ifer-ai/memory-pipeline'
import type { Session } from '@ifer-ai/runtime'

/** Source anchors built by a record node. */
export type RecordNodeSource = MemoryPipelineInput['source']

/** Dependencies for one minimal record node. */
export interface RecordNodeOptions {
  readonly pipeline: MemoryPipeline
  readonly scenario: string
  /** Node id written to `source.node`. */
  readonly nodeId: string
}

/** One explicit candidate to record from a completed session turn. */
export interface RecordNodeInput {
  readonly session: Session
  readonly turnId: string
  readonly candidate: string
  /** Optional evidence override; defaults to the final response event of the turn. */
  readonly evidence?: string
}

/** Pipeline outcome plus the source anchors used for this record node run. */
export type RecordNodeOutcome = MemoryPipelineOutcome & {
  readonly source: RecordNodeSource
}

/** Result of one record node run. */
export type RecordNodeResult = MemoryPipelineResult<RecordNodeOutcome>

/** Minimal record-node adapter: explicit candidate in, memory-pipeline out. */
export interface RecordNode {
  run(input: RecordNodeInput): Promise<RecordNodeResult>
}
