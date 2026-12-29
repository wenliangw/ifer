import type { LLMModelConfig } from '../types/config.ts'
import type { LLMMessage } from '../types/message.ts'
import type { LLMRequest } from '../types/request.ts'
import type { ToolCall } from '../types/tool.ts'

function toolCallBody(call: ToolCall): Record<string, unknown> {
  return {
    id: call.id,
    type: 'function',
    function: { name: call.name, arguments: call.arguments },
  }
}

function messageBody(message: LLMMessage): Record<string, unknown> {
  if (message.role === 'assistant') {
    const body: Record<string, unknown> = { role: 'assistant' }
    if (message.content !== undefined) {
      body['content'] = message.content
    }
    if (message.toolCalls !== undefined && message.toolCalls.length > 0) {
      body['tool_calls'] = message.toolCalls.map(toolCallBody)
    }
    return body
  }
  if (message.role === 'tool') {
    return { role: 'tool', tool_call_id: message.toolCallId, content: message.content }
  }
  return { role: message.role, content: message.content }
}

/** Absolute chat-completions endpoint for an OpenAI-compatible base URL. */
export function endpointOf(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/chat/completions`
}

/** OpenAI-compatible request body for one streaming chat completion. */
export function requestBodyOf(
  model: LLMModelConfig,
  request: LLMRequest,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: model.model,
    messages: request.messages.map(messageBody),
    stream: true,
  }
  if (request.tools !== undefined && request.tools.length > 0) {
    body['tools'] = request.tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    }))
  }
  if (model.maxOutputTokens !== undefined) {
    body['max_tokens'] = model.maxOutputTokens
  }
  return body
}
