/**
 * @ifer-ai/harness — minimal agent orchestration layer.
 *
 * Owns instructions, allowed toolsets, optional session/turn lifecycle and a minimal record-node
 * adapter over the memory pipeline, and delegates the mechanical loop to `@ifer-ai/runtime`.
 * It contains no UI, transport, sandbox or runtime loop code.
 */

export { createHarness, createRecordNode } from './core/index.ts'
export type {
  Harness,
  HarnessInput,
  HarnessOptions,
  RecordNode,
  RecordNodeInput,
  RecordNodeOptions,
  RecordNodeOutcome,
  RecordNodeResult,
  RecordNodeSource,
} from './types/index.ts'
