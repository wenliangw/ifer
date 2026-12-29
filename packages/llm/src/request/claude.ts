import { LLM_CODE } from '../constants/index.ts'
import { ANTHROPIC_VERSION, CLAUDE_MESSAGES_PATH, CLAUDE_VERSION_PREFIX } from '../constants/index.ts'
import type { LLMChunk, LLMFinishReason } from '../types/index.ts'
import type { LLMModelConfig } from '../types/index.ts'
import type { LLMMessage } from '../types/index.ts'
import type { LLMHttpRequest, LLMRequest } from '../types/index.ts'
import type { ToolCallDraft } from '../types/index.ts'
import { buildErrorChunk, messageOf } from '../utils/index.ts'
import { recordOf } from '../utils/index.ts'
import { assembleToolCalls } from '../tool-calls/index.ts'

function claudeEndpointOf(baseUrl: string): string {
  const root = baseUrl.replace(/\/+$/, '')
  if (root.endsWith(CLAUDE_VERSION_PREFIX)) {
    return `${root}${CLAUDE_MESSAGES_PATH}`
  }
  return `${root}${CLAUDE_VERSION_PREFIX}${CLAUDE_MESSAGES_PATH}`
}

function parseClaudeToolInput(argumentsText: string): Readonly<Record<string, unknown>> {
  if (argumentsText === '') {
    return {}
  }
  const parsed: unknown = JSON.parse(argumentsText)
  const record = recordOf(parsed)
  if (record === undefined) {
    throw new Error('assistant tool call arguments must be a JSON object')
  }
  return record
}

function claudeMessagesOf(messages: readonly LLMMessage[]): {
  system: string | undefined
  messages: Array<{ role: 'user' | 'assistant'; content: Array<Record<string, unknown>> }>
} {
  const systemParts: string[] = []
  const converted: Array<{
    role: 'user' | 'assistant'
    content: Array<Record<string, unknown>>
  }> = []
  for (const message of messages) {
    if (message.role === 'system') {
      systemParts.push(message.content)
      continue
    }
    const role = message.role === 'assistant' ? 'assistant' : 'user'
    const blocks: Array<Record<string, unknown>> = []
    if (message.role === 'tool') {
      blocks.push({
        type: 'tool_result',
        tool_use_id: message.toolCallId,
        content: message.content,
      })
    } else if (message.role === 'assistant') {
      if (message.content !== undefined && message.content !== '') {
        blocks.push({ type: 'text', text: message.content })
      }
      if (message.toolCalls !== undefined) {
        for (const call of message.toolCalls) {
          blocks.push({
            type: 'tool_use',
            id: call.id,
            name: call.name,
            input: parseClaudeToolInput(call.arguments),
          })
        }
      }
    } else {
      blocks.push({ type: 'text', text: message.content })
    }
    if (blocks.length === 0) {
      continue
    }
    const last = converted[converted.length - 1]
    if (last !== undefined && last.role === role) {
      last.content.push(...blocks)
    } else {
      converted.push({ role, content: blocks })
    }
  }
  const systemText = systemParts.join('\n\n')
  const system = systemText === '' ? undefined : systemText
  return { system, messages: converted }
}

/** Builds the Claude Messages API request. */
export function claudeRequestOf(
  model: LLMModelConfig,
  request: LLMRequest,
): LLMHttpRequest {
  if (model.maxOutputTokens === undefined) {
    throw new Error('claude models require maxOutputTokens')
  }
  const converted = claudeMessagesOf(request.messages)
  const body: Record<string, unknown> = {
    model: model.model,
    max_tokens: model.maxOutputTokens,
    messages: converted.messages,
    stream: true,
  }
  if (converted.system !== undefined) {
    body['system'] = converted.system
  }
  if (request.tools !== undefined && request.tools.length > 0) {
    body['tools'] = request.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.parameters,
    }))
  }
  return {
    url: claudeEndpointOf(model.baseUrl),
    headers: {
      'x-api-key': model.apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type': 'application/json',
      accept: 'text/event-stream',
    },
    body,
  }
}

function claudeFinishReasonOf(value: unknown): LLMFinishReason | undefined {
  if (value === 'end_turn') {
    return 'stop'
  }
  if (value === 'tool_use') {
    return 'tool-calls'
  }
  if (value === 'max_tokens') {
    return 'length'
  }
  if (value === 'stop_sequence') {
    return 'stop'
  }
  if (value === 'refusal') {
    return 'content-filter'
  }
  if (typeof value === 'string' && value !== '') {
    return 'other'
  }
  return undefined
}

function blockIndexOf(event: Record<string, unknown>): number {
  const raw = event['index']
  return typeof raw === 'number' ? raw : 0
}

/** Normalizes a Claude Messages SSE stream into LLM chunks. */
export async function* claudeChunksOf(
  events: AsyncIterable<string>,
): AsyncGenerator<LLMChunk, void, void> {
  const drafts = new Map<number, ToolCallDraft>()
  let finishReason: LLMFinishReason | undefined
  let inputTokens: number | undefined
  let outputTokens: number | undefined
  for await (const data of events) {
    let payload: unknown
    try {
      payload = JSON.parse(data)
    } catch (error) {
      yield buildErrorChunk(LLM_CODE.STREAM_INVALID, messageOf(error))
      return
    }
    const event = recordOf(payload)
    if (event === undefined) {
      yield buildErrorChunk(LLM_CODE.STREAM_INVALID, 'SSE data is not an object')
      return
    }
    const type = event['type']
    if (type === 'error') {
      const errorPayload = recordOf(event['error'])
      const providerMessage = errorPayload?.['message']
      yield buildErrorChunk(
        LLM_CODE.PROVIDER_ERROR,
        typeof providerMessage === 'string' ? providerMessage : undefined,
      )
      return
    }
    if (type === 'message_start') {
      const message = recordOf(event['message'])
      if (message !== undefined) {
        const usage = recordOf(message['usage'])
        if (usage !== undefined) {
          if (typeof usage['input_tokens'] === 'number') {
            inputTokens = usage['input_tokens']
          }
          if (typeof usage['output_tokens'] === 'number') {
            outputTokens = usage['output_tokens']
          }
        }
      }
      continue
    }
    if (type === 'content_block_start') {
      const index = blockIndexOf(event)
      const block = recordOf(event['content_block'])
      if (block === undefined) {
        continue
      }
      const blockType = block['type']
      if (blockType === 'text') {
        const text = block['text']
        if (typeof text === 'string' && text !== '') {
          yield { type: 'text', delta: text }
        }
        continue
      }
      if (blockType === 'thinking') {
        const thinking = block['thinking']
        if (typeof thinking === 'string' && thinking !== '') {
          yield { type: 'reasoning', delta: thinking }
        }
        continue
      }
      if (blockType === 'tool_use') {
        const draft = drafts.get(index) ?? { id: '', name: '', arguments: '' }
        const id = block['id']
        if (typeof id === 'string') {
          draft.id = id
        }
        const name = block['name']
        if (typeof name === 'string') {
          draft.name = name
        }
        drafts.set(index, draft)
      }
      continue
    }
    if (type === 'content_block_delta') {
      const delta = recordOf(event['delta'])
      if (delta === undefined) {
        continue
      }
      const deltaType = delta['type']
      if (deltaType === 'text_delta') {
        const text = delta['text']
        if (typeof text === 'string' && text !== '') {
          yield { type: 'text', delta: text }
        }
        continue
      }
      if (deltaType === 'thinking_delta') {
        const thinking = delta['thinking']
        if (typeof thinking === 'string' && thinking !== '') {
          yield { type: 'reasoning', delta: thinking }
        }
        continue
      }
      if (deltaType === 'input_json_delta') {
        const partial = delta['partial_json']
        if (typeof partial === 'string') {
          const index = blockIndexOf(event)
          const draft = drafts.get(index) ?? { id: '', name: '', arguments: '' }
          draft.arguments += partial
          drafts.set(index, draft)
        }
      }
      continue
    }
    if (type === 'message_delta') {
      const delta = recordOf(event['delta'])
      if (delta !== undefined) {
        const stop = claudeFinishReasonOf(delta['stop_reason'])
        if (stop !== undefined) {
          finishReason = stop
        }
      }
      const usage = recordOf(event['usage'])
      if (usage !== undefined) {
        if (typeof usage['input_tokens'] === 'number') {
          inputTokens = usage['input_tokens']
        }
        if (typeof usage['output_tokens'] === 'number') {
          outputTokens = usage['output_tokens']
        }
      }
      continue
    }
    if (type === 'message_stop') {
      break
    }
  }
  const toolCalls = assembleToolCalls(drafts)
  if (toolCalls === undefined) {
    yield buildErrorChunk(LLM_CODE.STREAM_INVALID, 'tool call is missing an id or name')
    return
  }
  for (const call of toolCalls) {
    const argumentsText = call.arguments === '' ? '{}' : call.arguments
    yield { type: 'tool-call', call: { id: call.id, name: call.name, arguments: argumentsText } }
  }
  if (inputTokens !== undefined || outputTokens !== undefined) {
    const usedInputTokens = inputTokens ?? 0
    const usedOutputTokens = outputTokens ?? 0
    yield {
      type: 'usage',
      inputTokens: usedInputTokens,
      outputTokens: usedOutputTokens,
    }
  }
  yield { type: 'finish', reason: finishReason ?? 'other' }
}
