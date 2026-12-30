/**
 * @ifer-ai/harness — minimal agent orchestration layer.
 *
 * Owns instructions, allowed toolsets and optional session/turn lifecycle for one agent, and
 * delegates the mechanical loop to `@ifer-ai/runtime`. It contains no UI, transport, storage
 * or runtime loop code.
 */

export { createHarness } from './core/index.ts'
export type { Harness, HarnessInput, HarnessOptions } from './types/index.ts'
