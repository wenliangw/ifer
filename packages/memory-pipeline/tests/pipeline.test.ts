import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { MEMORY_CODE, createMemory } from '@ifer-ai/memory'
import type { MemoryLeaf, MemoryResult } from '@ifer-ai/memory'
import { createSkills } from '@ifer-ai/skills'
import type { LLMChunk, LLMRequest, ToolCall } from '@ifer-ai/llm'
import { MEMORY_PIPELINE_CODE, createMemoryPipeline } from '../src/index.ts'
import type {
  MemoryPipelineModel,
  MemoryPipelineOutcome,
  MemoryPipelineResult,
} from '../src/index.ts'

function memoryRoot(): string {
  return mkdtempSync(join(tmpdir(), 'ifer-memory-pipeline-'))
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
): MemoryPipelineModel {
  let next = 0
  return {
    stream: async function* (request): AsyncGenerator<LLMChunk, void, void> {
      requests.push({ ...request, messages: [...request.messages] })
      const chunks = steps[next] ?? []
      next += 1
      for (const chunk of chunks) {
        yield chunk
      }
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
const PATH = 'scenarios/code/taste/code-development-norms.md'

describe('memory pipeline', () => {
  test('uses memory tools, feeds results back, and writes a new leaf with the input source', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const requests: LLMRequest[] = []
    const llm = scriptedModel(
      [
        toolStep(call('call-1', 'memory_ls', {})),
        toolStep(
          call('call-2', 'memory_write', {
            path: PATH,
            input: {
              when: ['when writing code'],
              applies: { nodes: ['implement'], tags: ['style'], enforcement: 'should' },
              body: 'Use files.',
            },
          }),
        ),
        textStep('Use files is worth keeping as a code development norm.'),
      ],
      requests,
    )
    const pipeline = createMemoryPipeline({ memory, llm, skills: createSkills() })

    const outcome = outcomeOf(
      await pipeline.process({ scenario: 'code', candidate: 'Use files.', source: SOURCE }),
    )
    expect(outcome.action).toBe('write')
    expect(outcome.reason).toBe('Use files is worth keeping as a code development norm.')
    expect(outcome.leaves).toHaveLength(1)
    expect(outcome.leaves[0]?.path).toBe(PATH)
    expect(outcome.leaves[0]?.source).toEqual(SOURCE)
    expect(outcome.leaves[0]?.author).toBe('agent')
    expect(outcome.leaves[0]?.body).toBe('Use files.')
    expect(outcome.leaves[0]?.fingerprint).toMatch(/^[0-9a-f]{64}$/)

    expect(requests[0]?.tools?.map((tool) => tool.name)).toEqual([
      'memory_ls',
      'memory_read',
      'memory_search',
      'memory_write',
      'memory_update',
      'memory_split',
    ])
    expect(requests[1]?.messages.some((message) => message.role === 'tool')).toBe(true)

    const read = leafOf(await memory.read(PATH))
    expect(read.body).toBe('Use files.')
    expect(read.source).toEqual(SOURCE)
  })

  test('reads a leaf and updates it through tool calls', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const parent = leafOf(
      await memory.write(PATH, {
        body: 'one',
        source: { thread: 'thread-0', node: 'node-0' },
      }),
    )
    const llm = scriptedModel([
      toolStep(call('call-1', 'memory_read', { path: PATH })),
      toolStep(
        call('call-2', 'memory_update', {
          path: PATH,
          expectedFingerprint: parent.fingerprint,
          patch: { body: 'two' },
        }),
      ),
      textStep('Refined the existing norm.'),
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

  test('splits a leaf into child leaves through tool calls', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const parent = leafOf(await memory.write(PATH, { body: 'one' }))
    const llm = scriptedModel([
      toolStep(call('call-1', 'memory_read', { path: PATH })),
      toolStep(
        call('call-2', 'memory_split', {
          path: PATH,
          expectedFingerprint: parent.fingerprint,
          children: [
            { slug: 'component-development-norms', input: { body: '## Component\n' } },
            { slug: 'design-language-norms', input: { body: '## Design\n' } },
          ],
        }),
      ),
      textStep('Split the norms into independent sub-areas.'),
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

  test('skips when the curator finishes without a mutation', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const llm = scriptedModel([textStep('Not worth long-term memory.')])
    const pipeline = createMemoryPipeline({ memory, llm, skills: createSkills() })

    const outcome = outcomeOf(
      await pipeline.process({ scenario: 'code', candidate: 'temporary', source: SOURCE }),
    )
    expect(outcome.action).toBe('skip')
    expect(outcome.reason).toBe('Not worth long-term memory.')
    expect(outcome.leaves).toEqual([])
  })

  test('allows only one successful mutation per run', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const secondPath = 'scenarios/code/taste/second-rule.md'
    const llm = scriptedModel([
      toolStep(call('call-1', 'memory_write', { path: PATH, input: { body: 'first' } })),
      toolStep(
        call('call-2', 'memory_write', { path: secondPath, input: { body: 'second' } }),
      ),
      textStep('Kept the first write.'),
    ])
    const pipeline = createMemoryPipeline({ memory, llm, skills: createSkills() })

    const outcome = outcomeOf(
      await pipeline.process({ scenario: 'code', candidate: 'two writes', source: SOURCE }),
    )
    expect(outcome.action).toBe('write')
    expect(outcome.leaves.map((leaf) => leaf.path)).toEqual([PATH])
    expect(await memory.read(secondPath)).toMatchObject({
      success: false,
      code: MEMORY_CODE.NOT_FOUND,
    })
  })

  test('rejects a non-slug scenario before calling the model', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const llm = scriptedModel([textStep('unused')])
    const pipeline = createMemoryPipeline({ memory, llm, skills: createSkills() })

    const result = await pipeline.process({
      scenario: 'Bad',
      candidate: 'Use files.',
      source: SOURCE,
    })
    expect(result).toMatchObject({
      success: false,
      code: MEMORY_PIPELINE_CODE.INVALID_INPUT,
    })
  })

  test('feeds a failed memory tool result back and lets the curator skip', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const requests: LLMRequest[] = []
    const llm = scriptedModel(
      [
        toolStep(
          call('call-1', 'memory_read', { path: 'scenarios/code/taste/missing.md' }),
        ),
        textStep('No existing leaf; skip.'),
      ],
      requests,
    )
    const pipeline = createMemoryPipeline({ memory, llm, skills: createSkills() })

    const outcome = outcomeOf(
      await pipeline.process({ scenario: 'code', candidate: 'temporary', source: SOURCE }),
    )
    expect(outcome.action).toBe('skip')
    expect(outcome.reason).toBe('No existing leaf; skip.')
    const toolMessage = requests[1]?.messages.find((message) => message.role === 'tool')
    expect(toolMessage?.role).toBe('tool')
    if (toolMessage?.role === 'tool') {
      expect(toolMessage.content).toContain(MEMORY_CODE.NOT_FOUND)
    }
  })

})
