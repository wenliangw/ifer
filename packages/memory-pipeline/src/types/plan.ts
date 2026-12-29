import type { MemorySplitChild, MemoryUpdateInput, MemoryWriteInput } from '@ifer-ai/memory'

/** The four operations the memory pipeline may apply. */
export type MemoryPipelineAction = 'skip' | 'write' | 'update' | 'split'

/** Validated operation plan produced from the second model response. */
export type MemoryPlan =
  | { readonly action: 'skip'; readonly reason: string }
  | {
      readonly action: 'write'
      readonly reason: string
      readonly path: string
      readonly input: MemoryWriteInput
    }
  | {
      readonly action: 'update'
      readonly reason: string
      readonly path: string
      readonly patch: MemoryUpdateInput
      readonly expectedFingerprint: string
    }
  | {
      readonly action: 'split'
      readonly reason: string
      readonly path: string
      readonly children: readonly MemorySplitChild[]
      readonly expectedFingerprint: string
    }
