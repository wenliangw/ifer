import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { MEMORY_CODE, createMemory, createMemoryToolset } from '@ifer-ai/memory'
import { RUNTIME_CODE, createRuntime } from '@ifer-ai/runtime'
import type { LLMChunk, LLMRequest, ToolCall } from '@ifer-ai/llm'
import type { RuntimeModel, RuntimeOutcome, RuntimeResult } from '@ifer-ai/runtime'
import { createHarness } from '../src/index.ts'

function memoryRoot(): string {
  return mkdtempSync(join(tmpdir(), 'ifer-harness-'))
}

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

function outcomeOf(result: RuntimeResult<RuntimeOutcome>): RuntimeOutcome {
  if (!result.success) {
    throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
  }
  return result.data
}

describe('harness', () => {
  test('runs an agent over read-only memory tools through the runtime', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const path = 'scenarios/code/taste/code-development-norms.md'
    await memory.write(path, { body: 'Use files.' })
    const tools = createMemoryToolset({ memory, scenario: 'code' })
    const requests: LLMRequest[] = []
    const runtime = createRuntime({
      llm: scriptedModel(
        [toolStep(call('call-1', 'memory_read', { path })), textStep('Found the code norm.')],
        requests,
      ),
      maxSteps: 4,
    })
    const harness = createHarness({
      runtime,
      instructions: 'Use the memory tools when relevant.',
      toolsets: [tools],
    })

    const outcome = outcomeOf(
      await harness.run({ message: 'What do we remember?' }),
    )
    expect(outcome.text).toBe('Found the code norm.')
    expect(outcome.messages[0]).toMatchObject({
      role: 'system',
      content: 'Use the memory tools when relevant.',
    })
    expect(outcome.messages[1]).toMatchObject({
      role: 'user',
      content: 'What do we remember?',
    })
    expect(requests[0]?.tools?.map((tool) => tool.name)).toEqual([
      'memory_ls',
      'memory_read',
      'memory_search',
    ])
    const toolMessage = outcome.messages.find((message) => message.role === 'tool')
    expect(toolMessage?.role).toBe('tool')
    if (toolMessage?.role === 'tool') {
      expect(toolMessage.content).toContain('Use files.')
    }
  })

  test('does not expose write tools when the harness is given a read-only toolset', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const tools = createMemoryToolset({ memory, scenario: 'code' })
    const target = 'scenarios/code/taste/new-rule.md'
    const runtime = createRuntime({
      llm: scriptedModel([
        toolStep(
          call('call-1', 'memory_write', {
            path: target,
            input: { body: 'new' },
          }),
        ),
        textStep('I cannot write memory.'),
      ]),
      maxSteps: 4,
    })
    const harness = createHarness({
      runtime,
      instructions: 'Use the memory tools when relevant.',
      toolsets: [tools],
    })

    const outcome = outcomeOf(await harness.run({ message: 'Remember this.' }))
    expect(outcome.text).toBe('I cannot write memory.')
    const toolMessage = outcome.messages.find((message) => message.role === 'tool')
    expect(toolMessage?.role).toBe('tool')
    if (toolMessage?.role === 'tool') {
      expect(toolMessage.content).toContain(RUNTIME_CODE.TOOL_FAILED)
    }
    expect(await memory.read(target)).toMatchObject({
      success: false,
      code: MEMORY_CODE.NOT_FOUND,
    })
  })
})
