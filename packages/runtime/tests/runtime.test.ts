import { describe, expect, test } from 'vitest'
import type { LLMChunk, LLMRequest, ToolCall } from '@ifer-ai/llm'
import {
  RUNTIME_CODE,
  createRuntime,
  createToolRegistry,
} from '../src/index.ts'
import type {
  RuntimeModel,
  RuntimeOutcome,
  RuntimeResult,
  RuntimeToolset,
} from '../src/index.ts'

function call(id: string, name: string, args: unknown): ToolCall {
  return { id, name, arguments: JSON.stringify(args) }
}

function toolStep(...calls: readonly ToolCall[]): LLMChunk[] {
  const chunks: LLMChunk[] = calls.map((toolCall) => ({ type: 'tool-call', call: toolCall }))
  chunks.push({ type: 'finish', reason: 'tool-calls' })
  return chunks
}

function textStep(text: string): LLMChunk[] {
  return [
    { type: 'text', delta: text },
    { type: 'finish', reason: 'stop' },
  ]
}

function scriptedModel(
  steps: readonly (readonly LLMChunk[])[],
  requests: LLMRequest[] = [],
): RuntimeModel {
  let next = 0
  return {
    stream: async function* (request: LLMRequest): AsyncGenerator<LLMChunk, void, void> {
      requests.push({ ...request, messages: [...request.messages] })
      const chunks = steps[next] ?? []
      next += 1
      for (const chunk of chunks) {
        yield chunk
      }
    },
  }
}

function echoToolset(received: string[] = []): RuntimeToolset {
  return {
    definitions: () => [
      {
        name: 'echo',
        description: 'Echo the raw arguments.',
        parameters: { type: 'object' },
      },
    ],
    execute: async (_name, argumentsText) => {
      received.push(argumentsText)
      return { success: true, data: argumentsText }
    },
  }
}

function outcomeOf(result: RuntimeResult<RuntimeOutcome>): RuntimeOutcome {
  if (!result.success) {
    throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
  }
  return result.data
}

describe('runtime', () => {
  test('builds a flat registry and rejects duplicates or unknown tools', async () => {
    const registry = createToolRegistry([echoToolset()])
    expect(registry.definitions().map((definition) => definition.name)).toEqual(['echo'])
    await expect(registry.execute('echo', '{"text":"hi"}')).resolves.toEqual({
      success: true,
      data: '{"text":"hi"}',
    })
    expect(() => createToolRegistry([echoToolset(), echoToolset()])).toThrow()
    await expect(registry.execute('missing', '{}')).rejects.toThrow()
  })

  test('runs a tool-call loop and returns the final text and full message history', async () => {
    const requests: LLMRequest[] = []
    const received: string[] = []
    const runtime = createRuntime({
      llm: scriptedModel(
        [toolStep(call('call-1', 'echo', { text: 'hi' })), textStep('done')],
        requests,
      ),
      maxSteps: 4,
    })

    const outcome = outcomeOf(
      await runtime.run({
        messages: [{ role: 'user', content: 'go' }],
        toolsets: [echoToolset(received)],
      }),
    )
    expect(outcome.text).toBe('done')
    expect(outcome.steps).toBe(2)
    expect(outcome.messages.map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'tool',
      'assistant',
    ])
    expect(received).toEqual(['{"text":"hi"}'])
    expect(requests[0]?.tools?.map((tool) => tool.name)).toEqual(['echo'])
    const toolMessage = outcome.messages.find((message) => message.role === 'tool')
    expect(toolMessage?.role).toBe('tool')
    if (toolMessage?.role === 'tool') {
      expect(toolMessage.content).toContain('hi')
    }
  })

  test('feeds an unknown tool failure back and lets the model continue', async () => {
    const runtime = createRuntime({
      llm: scriptedModel([
        toolStep(call('call-1', 'missing', {})),
        textStep('recovered'),
      ]),
    })

    const outcome = outcomeOf(
      await runtime.run({ messages: [{ role: 'user', content: 'go' }] }),
    )
    expect(outcome.text).toBe('recovered')
    const toolMessage = outcome.messages.find((message) => message.role === 'tool')
    expect(toolMessage?.role).toBe('tool')
    if (toolMessage?.role === 'tool') {
      expect(toolMessage.content).toContain(RUNTIME_CODE.TOOL_FAILED)
    }
  })

  test('returns STEP_LIMIT when model steps are exhausted', async () => {
    const runtime = createRuntime({
      llm: scriptedModel([
        toolStep(call('call-1', 'echo', {})),
        toolStep(call('call-2', 'echo', {})),
      ]),
      maxSteps: 1,
    })

    const result = await runtime.run({
      messages: [{ role: 'user', content: 'go' }],
      toolsets: [echoToolset()],
    })
    expect(result).toMatchObject({
      success: false,
      code: RUNTIME_CODE.STEP_LIMIT,
    })
  })

  test('rejects empty input messages', async () => {
    const runtime = createRuntime({ llm: scriptedModel([]) })
    const result = await runtime.run({ messages: [] })
    expect(result).toMatchObject({
      success: false,
      code: RUNTIME_CODE.INVALID_INPUT,
    })
  })
})
