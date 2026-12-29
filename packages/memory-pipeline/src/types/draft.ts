import type { MemoryApplies, MemoryKind } from '@ifer-ai/memory'

/** First-pass semantic draft; path and store metadata are added by the pipeline. */
export interface MemoryDraft {
  readonly kind: MemoryKind
  readonly area: readonly string[]
  readonly leaf: string
  readonly when: readonly string[]
  readonly applies: MemoryApplies
  readonly body: string
}
