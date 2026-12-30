import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import type { LLMChunk, LLMRequest, ToolCall } from '@ifer-ai/llm'
import {
  RUNTIME_CODE,
  SESSION_CODE,
  createFileSessionStore,
  createRuntime,
} from '../src/index.ts'
import type {
  RuntimeModel,
  RuntimeOutcome,
  RuntimeResult,
  RuntimeToolset,
} from '../src/index.ts'

function sessionRoot(): string {
  return mkdtempSync(join(tmpdir(), 'ifer-session-'))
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

function scriptedModel(steps: readonly (readonly LLMChunk[])[]): RuntimeModel {
  let next = 0
  return {
    stream: async function* (_request: LLMRequest): AsyncGenerator<LLMChunk, void, void> {
      const chunks = steps[next] ?? []
      next += 1
      for (const chunk of chunks) {
        yield chunk
      }
    },
  }
}

function echoToolset(): RuntimeToolset {
  return {
    definitions: () => [
      {
        name: 'echo',
        description: 'Echo the raw arguments.',
        parameters: { type: 'object' },
      },
    ],
    execute: async (_name, argumentsText) => ({ success: true, data: argumentsText }),
  }
}

function outcomeOf(result: RuntimeResult<RuntimeOutcome>): RuntimeOutcome {
  if (!result.success) {
    throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
  }
  return result.data
}

describe('session', () => {
  test('appends events, derives messages and steps, and reloads from disk', async () => {
    const root = sessionRoot()
    const store = createFileSessionStore({ root })
    const created = await store.create()
    expect(created).toMatchObject({ success: true, code: SESSION_CODE.SUCCESS })
    if (!created.success) {
      throw new Error('session creation failed')
    }
    const session = created.data
    expect(session.id).toMatch(/^session-/)

    const request = {
      messages: [
        { role: 'system' as const, content: 'instructions' },
        { role: 'user' as const, content: 'go' },
      ],
      tools: [
        {
          name: 'echo',
          description: 'Echo.',
          parameters: { type: 'object' as const },
        },
      ],
    }
    const appended = [
      await session.append({
        type: 'turn/started',
        data: { turnId: 'turn-1', message: { role: 'user', content: 'go' } },
      }),
      await session.append({
        type: 'step/requested',
        data: { turnId: 'turn-1', stepId: 'step-1', index: 1, request },
      }),
      await session.append({
        type: 'step/responded',
        data: {
          turnId: 'turn-1',
          stepId: 'step-1',
          index: 1,
          response: {
            text: '',
            toolCalls: [call('call-1', 'echo', { text: 'hi' })],
            finishReason: 'tool-calls',
          },
        },
      }),
      await session.append({
        type: 'tool/completed',
        data: {
          turnId: 'turn-1',
          stepId: 'step-1',
          toolCallId: 'call-1',
          name: 'echo',
          content: '{"success":true}',
        },
      }),
      await session.append({
        type: 'step/completed',
        data: { turnId: 'turn-1', stepId: 'step-1', index: 1 },
      }),
      await session.append({
        type: 'step/requested',
        data: { turnId: 'turn-1', stepId: 'step-2', index: 2, request },
      }),
      await session.append({
        type: 'step/responded',
        data: {
          turnId: 'turn-1',
          stepId: 'step-2',
          index: 2,
          response: {
            text: 'done',
            toolCalls: [],
            finishReason: 'stop',
          },
        },
      }),
      await session.append({
        type: 'step/completed',
        data: { turnId: 'turn-1', stepId: 'step-2', index: 2 },
      }),
      await session.append({
        type: 'turn/completed',
        data: { turnId: 'turn-1' },
      }),
    ]
    expect(appended.every((event) => event.success)).toBe(true)
    expect(session.events().map((event) => event.seq)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ])
    expect(session.events()[0]?.eventId).toContain(session.id)
    expect(session.messages().map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'tool',
      'assistant',
    ])
    const firstAssistant = session.messages()[1]
    expect(firstAssistant).toMatchObject({
      role: 'assistant',
      toolCalls: [call('call-1', 'echo', { text: 'hi' })],
    })
    expect(session.steps()).toHaveLength(2)
    expect(session.steps().map((step) => step.status)).toEqual([
      'completed',
      'completed',
    ])
    expect(session.steps()[0]?.toolResults).toEqual([
      {
        toolCallId: 'call-1',
        name: 'echo',
        content: '{"success":true}',
      },
    ])
    expect(session.steps()[0]?.response?.finishReason).toBe('tool-calls')

    const reopened = await createFileSessionStore({ root }).open(session.id)
    expect(reopened).toMatchObject({ success: true })
    if (!reopened.success) {
      throw new Error('session open failed')
    }
    expect(reopened.data.messages()).toEqual(session.messages())
    expect(reopened.data.steps()).toEqual(session.steps())
  })

  test('returns session errors for invalid ids, missing sessions and corrupt files', async () => {
    const root = sessionRoot()
    const store = createFileSessionStore({ root })
    await expect(store.open('not-a-session')).resolves.toMatchObject({
      success: false,
      code: SESSION_CODE.INVALID_ID,
    })
    await expect(
      store.open('session-00000000-0000-0000-0000-000000000000'),
    ).resolves.toMatchObject({
      success: false,
      code: SESSION_CODE.NOT_FOUND,
    })
    const created = await store.create()
    if (!created.success) {
      throw new Error('session creation failed')
    }
    writeFileSync(join(root, `${created.data.id}.jsonl`), 'not json\n')
    await expect(store.open(created.data.id)).resolves.toMatchObject({
      success: false,
      code: SESSION_CODE.CORRUPT,
    })
  })

  test('runtime records step and tool events into an attached session', async () => {
    const store = createFileSessionStore({ root: sessionRoot() })
    const created = await store.create()
    if (!created.success) {
      throw new Error('session creation failed')
    }
    const session = created.data
    await session.append({
      type: 'turn/started',
      data: { turnId: 'turn-1', message: { role: 'user', content: 'go' } },
    })
    const runtime = createRuntime({
      llm: scriptedModel([toolStep(call('call-1', 'echo', { text: 'hi' })), textStep('done')]),
      maxSteps: 4,
    })

    const invalid = await runtime.run({
      messages: [{ role: 'user', content: 'go' }],
      session,
    })
    expect(invalid).toMatchObject({
      success: false,
      code: RUNTIME_CODE.INVALID_INPUT,
    })
    const outcome = outcomeOf(
      await runtime.run({
        messages: [{ role: 'user', content: 'go' }],
        toolsets: [echoToolset()],
        session,
        turnId: 'turn-1',
      }),
    )
    expect(outcome.text).toBe('done')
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
    ])
    expect(session.messages().map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'tool',
      'assistant',
    ])
    expect(session.steps().map((step) => step.status)).toEqual([
      'completed',
      'completed',
    ])
    expect(session.steps()[0]?.request.tools?.map((tool) => tool.name)).toEqual(['echo'])
    expect(session.steps()[0]?.response?.finishReason).toBe('tool-calls')
    expect(session.steps()[1]?.response?.finishReason).toBe('stop')
  })
})
