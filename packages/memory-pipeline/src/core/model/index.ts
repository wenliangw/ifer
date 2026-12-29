import type { LLMMessage } from '@ifer-ai/llm'
import type { MemoryPipelineModel, ModelTextResult } from '../../types/index.ts'
import { messageOf } from '../../utils/index.ts'

/** Collects the text stream from one model request. */
export async function completeModel(
  model: MemoryPipelineModel,
  messages: readonly LLMMessage[],
): Promise<ModelTextResult> {
  let text = ''
  try {
    for await (const chunk of model.stream({ messages })) {
      if (chunk.type === 'text') {
        text += chunk.delta
        continue
      }
      if (chunk.type === 'error') {
        const detail = chunk.reason === undefined ? chunk.code : `${chunk.code}: ${chunk.reason}`
        return { ok: false, reason: detail }
      }
    }
  } catch (error) {
    return { ok: false, reason: messageOf(error) }
  }
  if (text.trim().length === 0) {
    return { ok: false, reason: 'model returned no text' }
  }
  return { ok: true, text }
}
