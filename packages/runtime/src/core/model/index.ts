import type {
  LLMFinishReason,
  LLMMessage,
  LLMRequest,
  LLMUsage,
  ToolCall,
  ToolDefinition,
} from '@ifer-ai/llm'
import type { RuntimeModel, RuntimeStepResult } from '../../types/index.ts'
import { messageOf } from '../../utils/index.ts'

/** Collects one model step's text and tool calls from the stream. */
export async function completeModelStep(
  model: RuntimeModel,
  messages: readonly LLMMessage[],
  tools: readonly ToolDefinition[],
): Promise<RuntimeStepResult> {
  let text = ''
  const toolCalls: ToolCall[] = []
  let finishReason: LLMFinishReason | undefined
  let usage: LLMUsage | undefined
  try {
    const request: LLMRequest = tools.length === 0 ? { messages } : { messages, tools }
    for await (const chunk of model.stream(request)) {
      if (chunk.type === 'text') {
        text += chunk.delta
        continue
      }
      if (chunk.type === 'tool-call') {
        toolCalls.push(chunk.call)
        continue
      }
      if (chunk.type === 'usage') {
        usage = { inputTokens: chunk.inputTokens, outputTokens: chunk.outputTokens }
        continue
      }
      if (chunk.type === 'finish') {
        finishReason = chunk.reason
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
  return {
    ok: true,
    text,
    toolCalls,
    ...(finishReason !== undefined ? { finishReason } : {}),
    ...(usage !== undefined ? { usage } : {}),
  }
}
