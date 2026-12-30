/**
 * @ifer-ai/harness — minimal agent orchestration layer.
 *
 * Owns instructions, allowed toolsets, optional session/turn lifecycle and optional
 * memory-pipeline curation for one agent, and delegates the mechanical loop to
 * `@ifer-ai/runtime`. It contains no UI, transport, storage or runtime loop code.
 */

export { createHarness } from './core/index.ts'
export type {
  Harness,
  HarnessInput,
  HarnessMemoryInput,
  HarnessMemoryOptions,
  HarnessMemoryOutcome,
  HarnessMemoryResult,
  HarnessOptions,
  HarnessRouteMemoryInput,
  HarnessRouteMemoryResult,
} from './types/index.ts'
