import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { MEMORY_CODE, createMemory } from '@ifer-ai/memory'
import type { MemoryLeaf, MemoryResult } from '@ifer-ai/memory'
import { createSkills } from '@ifer-ai/skills'
import type { LLMChunk } from '@ifer-ai/llm'
import { MEMORY_PIPELINE_CODE, createMemoryPipeline } from '../src/index.ts'
import type {
  MemoryPipelineModel,
  MemoryPipelineOutcome,
  MemoryPipelineResult,
} from '../src/index.ts'

function memoryRoot(): string {
  return mkdtempSync(join(tmpdir(), 'ifer-memory-pipeline-'))
}

function scriptedModel(responses: readonly string[]): MemoryPipelineModel {
  let next = 0
  return {
    stream: async function* (): AsyncGenerator<LLMChunk, void, void> {
      const text = responses[next] ?? ''
      next += 1
      yield { type: 'text', delta: text }
      yield { type: 'finish', reason: 'stop' }
    },
  }
}

function outcomeOf(result: MemoryPipelineResult<MemoryPipelineOutcome>): MemoryPipelineOutcome {
  if (!result.success) {
    throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
  }
  return result.data
}

function leafOf(result: MemoryResult<MemoryLeaf>): MemoryLeaf {
  if (!result.success) {
    throw new Error(`expected success, got ${result.code}`)
  }
  return result.data
}

const SOURCE = { thread: 'thread-1', node: 'node-1', evidence: 'task-entry-1' }
const DRAFT = {
  kind: 'taste',
  area: [],
  leaf: 'code-development-norms',
  when: ['when writing code'],
  applies: { nodes: ['implement'], tags: ['style'], enforcement: 'should' },
  body: 'Use files.',
}
const PATH = 'scenarios/code/taste/code-development-norms.md'

describe('memory pipeline', () => {
  test('distils a candidate and writes a new leaf with the input source', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const llm = scriptedModel([
      JSON.stringify(DRAFT),
      JSON.stringify({
        action: 'write',
        reason: 'new taste',
        path: PATH,
        input: { when: DRAFT.when, applies: DRAFT.applies, body: DRAFT.body },
      }),
    ])
    const pipeline = createMemoryPipeline({ memory, llm, skills: createSkills() })

    const outcome = outcomeOf(
      await pipeline.process({ scenario: 'code', candidate: 'Use files.', source: SOURCE }),
    )
    expect(outcome.action).toBe('write')
    expect(outcome.leaves).toHaveLength(1)
    expect(outcome.leaves[0]?.path).toBe(PATH)
    expect(outcome.leaves[0]?.source).toEqual(SOURCE)
    expect(outcome.leaves[0]?.author).toBe('agent')
    expect(outcome.leaves[0]?.body).toBe('Use files.')
    expect(outcome.leaves[0]?.fingerprint).toMatch(/^[0-9a-f]{64}$/)

    const read = leafOf(await memory.read(PATH))
    expect(read.body).toBe('Use files.')
    expect(read.source).toEqual(SOURCE)
  })

  test('updates an existing leaf through the evolution plan', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const parent = leafOf(
      await memory.write(PATH, {
        body: 'one',
        source: { thread: 'thread-0', node: 'node-0' },
      }),
    )
    const llm = scriptedModel([
      JSON.stringify(DRAFT),
      JSON.stringify({
        action: 'update',
        reason: 'refine the norm',
        path: PATH,
        patch: { body: 'two' },
        expectedFingerprint: parent.fingerprint,
      }),
    ])
    const pipeline = createMemoryPipeline({ memory, llm, skills: createSkills() })

    const outcome = outcomeOf(
      await pipeline.process({ scenario: 'code', candidate: 'new body', source: SOURCE }),
    )
    expect(outcome.action).toBe('update')
    expect(outcome.leaves[0]?.body).toBe('two')
    expect(outcome.leaves[0]?.revision).toBe(2)
    const read = leafOf(await memory.read(PATH))
    expect(read.body).toBe('two')
    expect(read.source).toEqual({ thread: 'thread-0', node: 'node-0' })
  })

  test('splits an existing leaf into children and removes the old leaf', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const parent = leafOf(await memory.write(PATH, { body: 'one' }))
    const llm = scriptedModel([
      JSON.stringify(DRAFT),
      JSON.stringify({
        action: 'split',
        reason: 'diverged into sub-areas',
        path: PATH,
        expectedFingerprint: parent.fingerprint,
        children: [
          { slug: 'component-development-norms', input: { body: '## Component\n' } },
          { slug: 'design-language-norms', input: { body: '## Design\n' } },
        ],
      }),
    ])
    const pipeline = createMemoryPipeline({ memory, llm, skills: createSkills() })

    const outcome = outcomeOf(
      await pipeline.process({ scenario: 'code', candidate: 'more norms', source: SOURCE }),
    )
    expect(outcome.action).toBe('split')
    expect(outcome.leaves.map((leaf) => leaf.path)).toEqual([
      'scenarios/code/taste/code-development-norms/component-development-norms.md',
      'scenarios/code/taste/code-development-norms/design-language-norms.md',
    ])
    expect(await memory.read(PATH)).toMatchObject({
      success: false,
      code: MEMORY_CODE.NOT_FOUND,
    })
  })

  test('skips when the plan says the candidate is not worth remembering', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const llm = scriptedModel([
      JSON.stringify(DRAFT),
      JSON.stringify({ action: 'skip', reason: 'not worth long-term memory' }),
    ])
    const pipeline = createMemoryPipeline({ memory, llm, skills: createSkills() })

    const outcome = outcomeOf(
      await pipeline.process({ scenario: 'code', candidate: 'temporary', source: SOURCE }),
    )
    expect(outcome.action).toBe('skip')
    expect(outcome.leaves).toEqual([])
  })

  test('returns INVALID_PLAN when the model does not produce a valid plan', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const llm = scriptedModel([JSON.stringify(DRAFT), 'not json'])
    const pipeline = createMemoryPipeline({ memory, llm, skills: createSkills() })

    const result = await pipeline.process({
      scenario: 'code',
      candidate: 'Use files.',
      source: SOURCE,
    })
    expect(result).toMatchObject({
      success: false,
      code: MEMORY_PIPELINE_CODE.INVALID_PLAN,
    })
  })
})
