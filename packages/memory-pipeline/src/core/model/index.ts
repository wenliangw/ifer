import type { LLMMessage, ToolCall, ToolDefinition } from '@ifer-ai/llm'
import type { MemoryPipelineModel, ModelStepResult } from '../../types/index.ts'
import { messageOf } from '../../utils/index.ts'

/** Collects one model step's text and tool calls from the stream. */
export async function completeModelStep(
  model: MemoryPipelineModel,
  messages: readonly LLMMessage[],
  tools: readonly ToolDefinition[],
): Promise<ModelStepResult> {
  let text = ''
  const toolCalls: ToolCall[] = []
  try {
    for await (const chunk of model.stream({ messages, tools })) {
      if (chunk.type === 'text') {
        text += chunk.delta
        continue
      }
      if (chunk.type === 'tool-call') {
        toolCalls.push(chunk.call)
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
  return { ok: true, text, toolCalls }
}
