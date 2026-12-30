import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createMemory } from '@ifer-ai/memory'
import {
  MEMORY_PIPELINE_CODE,
  createMemoryPipeline,
} from '@ifer-ai/memory-pipeline'
import type { MemoryPipeline } from '@ifer-ai/memory-pipeline'
import { createSkills } from '@ifer-ai/skills'
import type { LLMChunk, LLMRequest, ToolCall } from '@ifer-ai/llm'
import {
  createFileSessionStore,
  createRuntime,
} from '@ifer-ai/runtime'
import type { Session } from '@ifer-ai/runtime'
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

function scriptedModel(steps: readonly (readonly LLMChunk[])[]): {
  stream: (request: LLMRequest) => AsyncGenerator<LLMChunk, void, void>
} {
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

async function seedCompletedTurn(session: Session, turnId: string): Promise<string> {
  const stepId = 'step-1'
  await session.append({
    type: 'turn/started',
    data: { turnId, message: { role: 'user', content: 'Record what we learned.' } },
  })
  await session.append({
    type: 'step/requested',
    data: {
      turnId,
      stepId,
      index: 1,
      request: {
        messages: [
          { role: 'system', content: 'instructions' },
          { role: 'user', content: 'Record what we learned.' },
        ],
      },
    },
  })
  await session.append({
    type: 'step/responded',
    data: {
      turnId,
      stepId,
      index: 1,
      response: {
        text: 'We always run pnpm check before committing.',
        toolCalls: [],
        finishReason: 'stop',
      },
    },
  })
  await session.append({
    type: 'step/completed',
    data: { turnId, stepId, index: 1 },
  })
  await session.append({
    type: 'turn/completed',
    data: { turnId },
  })
  const responseEvent = session
    .events()
    .findLast(
      (event) => event.type === 'step/responded' && event.data.turnId === turnId,
    )
  if (responseEvent === undefined) {
    throw new Error('seed turn did not record a response')
  }
  return responseEvent.eventId
}

describe('harness memory curation', () => {
  test('consumes memory-pipeline with a session source and an explicit candidate', async () => {
    const sessionStore = createFileSessionStore({
      root: tempRoot('ifer-memory-session-'),
    })
    const created = await sessionStore.create()
    if (!created.success) {
      throw new Error('session creation failed')
    }
    const session = created.data
    const turnId = 'turn-memory-1'
    const evidence = await seedCompletedTurn(session, turnId)

    const memory = createMemory({ root: tempRoot('ifer-memory-curation-') })
    const pipeline = createMemoryPipeline({
      memory,
      llm: scriptedModel([
        toolStep(
          call('call-1', 'memory_write', {
            path: 'scenarios/code/convention/run-checks-before-commit.md',
            input: { body: 'Run pnpm check before every commit.' },
          }),
        ),
        textStep('Recorded the commit-check convention.'),
      ]),
      skills: createSkills(),
    })
    const runtime = createRuntime({ llm: scriptedModel([]) })
    const harness = createHarness({
      runtime,
      instructions: 'Use memory when relevant.',
      memory: { store: memory, pipeline, scenario: 'code' },
    })

    const result = await harness.curateMemory({
      session,
      turnId,
      candidate: 'Run pnpm check before every commit.',
    })
    if (!result.success) {
      throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
    }
    expect(result.data.action).toBe('write')
    expect(result.data.reason).toBe('Recorded the commit-check convention.')
    expect(result.data.source).toEqual({
      thread: session.id,
      evidence,
    })
    expect(result.data.leaves).toHaveLength(1)
    expect(result.data.leaves[0]?.path).toBe(
      'scenarios/code/convention/run-checks-before-commit.md',
    )
    expect(result.data.leaves[0]?.source).toEqual({
      thread: session.id,
      evidence,
    })
  })

  test('rejects an incomplete turn before invoking the pipeline', async () => {
    const sessionStore = createFileSessionStore({
      root: tempRoot('ifer-memory-session-'),
    })
    const created = await sessionStore.create()
    if (!created.success) {
      throw new Error('session creation failed')
    }
    const memory = createMemory({ root: tempRoot('ifer-memory-curation-') })
    const pipeline: MemoryPipeline = {
      process: async () => {
        throw new Error('pipeline must not run for an incomplete turn')
      },
    }
    const runtime = createRuntime({ llm: scriptedModel([]) })
    const harness = createHarness({
      runtime,
      instructions: 'Use memory when relevant.',
      memory: { store: memory, pipeline, scenario: 'code' },
    })

    const result = await harness.curateMemory({
      session: created.data,
      turnId: 'turn-missing',
      candidate: 'Run pnpm check before every commit.',
    })
    expect(result).toMatchObject({
      success: false,
      code: MEMORY_PIPELINE_CODE.INVALID_INPUT,
    })
  })

  test('returns routed memory candidates without injecting or budgeting them', async () => {
    const memory = createMemory({ root: tempRoot('ifer-memory-route-') })
    await memory.write('scenarios/code/convention/testing-rule.md', {
      body: 'Run the tests before committing.',
      applies: {
        nodes: ['implement'],
        tags: ['testing'],
        enforcement: 'should',
      },
    })
    await memory.write('scenarios/code/convention/always-rule.md', {
      body: 'Always keep the change reviewable.',
      applies: {
        nodes: ['research'],
        enforcement: 'must',
      },
    })
    await memory.write('scenarios/code/convention/review-rule.md', {
      body: 'Ask for a review.',
      applies: {
        nodes: ['review'],
        enforcement: 'should',
      },
    })
    const pipeline = createMemoryPipeline({
      memory,
      llm: scriptedModel([]),
      skills: createSkills(),
    })
    const runtime = createRuntime({ llm: scriptedModel([]) })
    const harness = createHarness({
      runtime,
      instructions: 'Use memory when relevant.',
      memory: { store: memory, pipeline, scenario: 'code' },
    })

    const result = await harness.routeMemory({
      node: { kind: 'implement', tags: ['testing'] },
    })
    if (!result.success) {
      throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
    }
    expect(result.data.map((leaf) => leaf.path)).toEqual([
      'scenarios/code/convention/always-rule.md',
      'scenarios/code/convention/testing-rule.md',
    ])
  })
})
