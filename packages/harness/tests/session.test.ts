import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createMemory, createMemoryToolset } from '@ifer-ai/memory'
import {
  RUNTIME_CODE,
  createFileSessionStore,
  createRuntime,
} from '@ifer-ai/runtime'
import type { LLMChunk, LLMRequest, ToolCall } from '@ifer-ai/llm'
import type {
  RuntimeModel,
  RuntimeOutcome,
  RuntimeResult,
} from '@ifer-ai/runtime'
import { createHarness } from '../src/index.ts'

function tempRoot(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix))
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

describe('harness session integration', () => {
  test('records turns and steps, derives history, and resumes through the same session', async () => {
    const sessionStore = createFileSessionStore({ root: tempRoot('ifer-session-') })
    const created = await sessionStore.create()
    if (!created.success) {
      throw new Error('session creation failed')
    }
    const session = created.data
    const memory = createMemory({ root: tempRoot('ifer-harness-session-') })
    const path = 'scenarios/code/taste/code-development-norms.md'
    await memory.write(path, { body: 'Use files.' })
    const requests: LLMRequest[] = []
    const runtime = createRuntime({
      llm: scriptedModel(
        [
          toolStep(call('call-1', 'memory_read', { path })),
          textStep('Found it.'),
          textStep('Second answer.'),
        ],
        requests,
      ),
      maxSteps: 4,
    })
    const harness = createHarness({
      runtime,
      instructions: 'Use the memory tools when relevant.',
      toolsets: [createMemoryToolset({ memory, scenario: 'code' })],
      session,
    })

    const first = outcomeOf(await harness.run({ message: 'What do we remember?' }))
    expect(first.text).toBe('Found it.')
    expect(session.messages().map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'tool',
      'assistant',
    ])
    expect(session.events().map((event) => event.type)).toEqual([
      'session/started',
      'turn/started',
      'step/requested',
      'step/responded',
      'tool/completed',
      'step/completed',
      'step/requested',
      'step/responded',
      'step/completed',
      'turn/completed',
    ])
    expect(session.steps()).toHaveLength(2)
    expect(session.steps()[0]?.request.messages[0]?.role).toBe('system')
    expect(session.steps()[0]?.request.tools?.map((tool) => tool.name)).toEqual([
      'memory_ls',
      'memory_read',
      'memory_search',
    ])

    const second = outcomeOf(await harness.run({ message: 'Again?' }))
    expect(second.text).toBe('Second answer.')
    expect(session.messages().map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'tool',
      'assistant',
      'user',
      'assistant',
    ])
    expect(session.events().map((event) => event.type)).toHaveLength(15)
    expect(session.steps()).toHaveLength(3)
    expect(requests[2]?.messages.map((message) => message.role)).toEqual([
      'system',
      'user',
      'assistant',
      'tool',
      'assistant',
      'user',
    ])

    const reopened = await sessionStore.open(session.id)
    if (!reopened.success) {
      throw new Error('session open failed')
    }
    expect(reopened.data.messages()).toEqual(session.messages())
    expect(reopened.data.steps()).toEqual(session.steps())
  })

  test('records turn failures in the session', async () => {
    const sessionStore = createFileSessionStore({ root: tempRoot('ifer-session-') })
    const created = await sessionStore.create()
    if (!created.success) {
      throw new Error('session creation failed')
    }
    const session = created.data
    const runtime = createRuntime({ llm: scriptedModel([[]]) })
    const harness = createHarness({
      runtime,
      instructions: 'No instructions.',
      session,
    })

    const result = await harness.run({ message: 'This will fail.' })
    expect(result).toMatchObject({
      success: false,
      code: RUNTIME_CODE.LLM_FAILED,
    })
    expect(session.events().map((event) => event.type)).toEqual([
      'session/started',
      'turn/started',
      'step/requested',
      'step/failed',
      'turn/failed',
    ])
    expect(session.messages().map((message) => message.role)).toEqual(['user'])
    expect(session.steps()[0]?.status).toBe('failed')
    expect(session.steps()[0]?.error?.code).toBe(RUNTIME_CODE.LLM_FAILED)
  })
})
