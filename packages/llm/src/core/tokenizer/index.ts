import type { LLMMessage } from '../../types/index.ts'
import type { LLMRequest, Tokenizer, ToolDefinition } from '../../types/index.ts'

const REQUEST_OVERHEAD_TOKENS = 32
const MESSAGE_OVERHEAD_TOKENS = 16
const TOOL_OVERHEAD_TOKENS = 16

function serializedBytes(value: unknown): number {
  const serialized = JSON.stringify(value)
  return serialized === undefined ? 0 : Buffer.byteLength(serialized, 'utf8')
}

/**
 * Creates a dependency-free conservative tokenizer.
 *
 * This is an upper-bound counter, not a model-specific tokenizer: it counts UTF-8 bytes of
 * serialized messages/tools plus framing overhead. It may overcount, but never relies on a
 * provider-specific vocabulary. A precise provider tokenizer can replace it through `Tokenizer`.
 */
export function createConservativeTokenizer(): Tokenizer {
  function countMessages(messages: readonly LLMMessage[]): number {
    let total = 0
    for (const message of messages) {
      total += serializedBytes(message) + MESSAGE_OVERHEAD_TOKENS
    }
    return total
  }

  function countTools(tools: readonly ToolDefinition[]): number {
    let total = 0
    for (const tool of tools) {
      total += serializedBytes(tool) + TOOL_OVERHEAD_TOKENS
    }
    return total
  }

  return {
    countText: (text) => Buffer.byteLength(text, 'utf8'),
    countMessages,
    countTools,
    countRequest: (request: LLMRequest) =>
      REQUEST_OVERHEAD_TOKENS +
      countMessages(request.messages) +
      countTools(request.tools ?? []),
  }
}
