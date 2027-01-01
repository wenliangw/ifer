import { describe, expect, test } from 'vitest'
import { createConservativeTokenizer } from '../src/index.ts'
import type { LLMRequest, ToolDefinition } from '../src/index.ts'

const userMessage = { role: 'user' as const, content: 'hello' }
const tool: ToolDefinition = {
  name: 'echo',
  description: 'Echo text.',
  parameters: { type: 'object' },
}

describe('tokenizer', () => {
  test('counts text by its conservative UTF-8 byte upper bound', () => {
    const tokenizer = createConservativeTokenizer()
    expect(tokenizer.countText('')).toBe(0)
    expect(tokenizer.countText('hello')).toBe(5)
    expect(tokenizer.countText('中文')).toBe(6)
  })

  test('counts messages, tools and the complete request consistently', () => {
    const tokenizer = createConservativeTokenizer()
    const request: LLMRequest = { messages: [userMessage] }
    const withTool: LLMRequest = { messages: [userMessage], tools: [tool] }
    expect(tokenizer.countMessages([userMessage])).toBeGreaterThan(
      tokenizer.countText(userMessage.content),
    )
    expect(tokenizer.countTools([tool])).toBeGreaterThan(0)
    expect(tokenizer.countRequest(request)).toBeGreaterThan(
      tokenizer.countMessages([userMessage]),
    )
    expect(tokenizer.countRequest(withTool)).toBeGreaterThan(
      tokenizer.countRequest(request),
    )
  })
})
