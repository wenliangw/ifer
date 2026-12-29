import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import {
  MEMORY_CODE,
  createMemory,
  createMemoryToolset,
} from '../src/index.ts'
import type {
  MemoryLeaf,
  MemoryOverview,
  MemoryResult,
} from '../src/index.ts'

function memoryRoot(): string {
  return mkdtempSync(join(tmpdir(), 'ifer-memory-tools-'))
}

function dataOf<T>(result: MemoryResult<unknown>): T {
  if (!result.success) {
    throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
  }
  return result.data as T
}

const SOURCE = { thread: 'thread-1', node: 'node-1', evidence: 'task-entry-1' }
const PATH = 'scenarios/code/taste/code-development-norms.md'
const DESIGN_PATH = 'scenarios/design/taste/design-rule.md'

describe('memory tools', () => {
  test('offers read tools by default and executes them within the tool scope', async () => {
    const memory = createMemory({ root: memoryRoot() })
    await memory.write(PATH, { body: 'Use files.' })
    await memory.write(DESIGN_PATH, { body: 'Use color tokens.' })
    const tools = createMemoryToolset({ memory, scenario: 'code' })

    expect(tools.definitions().map((definition) => definition.name)).toEqual([
      'memory_ls',
      'memory_read',
      'memory_search',
    ])

    const overview = dataOf<MemoryOverview>(await tools.execute('memory_ls', '{}'))
    expect(overview.path).toBe('scenarios/code')
    expect(overview.folders.map((folder) => folder.name)).toEqual(['taste'])

    const leaf = dataOf<MemoryLeaf>(
      await tools.execute('memory_read', JSON.stringify({ path: PATH })),
    )
    expect(leaf.body).toBe('Use files.')

    const found = dataOf<readonly MemoryLeaf[]>(
      await tools.execute('memory_search', JSON.stringify({ query: 'files' })),
    )
    expect(found.map((hit) => hit.path)).toEqual([PATH])

    const denied = await tools.execute(
      'memory_write',
      JSON.stringify({ path: 'scenarios/code/taste/new-rule.md', input: { body: 'new' } }),
    )
    expect(denied).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
  })

  test('executes write, update, and split tools with source injection', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const tools = createMemoryToolset({
      memory,
      scenario: 'code',
      source: SOURCE,
      allowWrite: true,
    })
    expect(tools.definitions().map((definition) => definition.name)).toEqual([
      'memory_ls',
      'memory_read',
      'memory_search',
      'memory_write',
      'memory_update',
      'memory_split',
    ])

    const written = dataOf<MemoryLeaf>(
      await tools.execute(
        'memory_write',
        JSON.stringify({
          path: PATH,
          input: {
            when: ['when writing code'],
            applies: { nodes: ['implement'], enforcement: 'should' },
            body: 'Use files.',
          },
        }),
      ),
    )
    expect(written.source).toEqual(SOURCE)
    expect(written.author).toBe('agent')

    const read = dataOf<MemoryLeaf>(
      await tools.execute('memory_read', JSON.stringify({ path: PATH })),
    )
    const updated = dataOf<MemoryLeaf>(
      await tools.execute(
        'memory_update',
        JSON.stringify({
          path: PATH,
          expectedFingerprint: read.fingerprint,
          patch: { body: 'Use files for storage.' },
        }),
      ),
    )
    expect(updated.revision).toBe(2)
    expect(updated.body).toBe('Use files for storage.')

    const latest = dataOf<MemoryLeaf>(
      await tools.execute('memory_read', JSON.stringify({ path: PATH })),
    )
    const split = dataOf<readonly MemoryLeaf[]>(
      await tools.execute(
        'memory_split',
        JSON.stringify({
          path: PATH,
          expectedFingerprint: latest.fingerprint,
          children: [
            { slug: 'component-development-norms', input: { body: 'Components.' } },
            { slug: 'design-language-norms', input: { body: 'Design.' } },
          ],
        }),
      ),
    )
    expect(split.map((child) => child.path).sort()).toEqual(
      [
        'scenarios/code/taste/code-development-norms/component-development-norms.md',
        'scenarios/code/taste/code-development-norms/design-language-norms.md',
      ].sort(),
    )
    expect(await memory.read(PATH)).toMatchObject({
      success: false,
      code: MEMORY_CODE.NOT_FOUND,
    })
  })

  test('rejects paths outside the configured scenario and prefix', async () => {
    const memory = createMemory({ root: memoryRoot() })
    await memory.write(PATH, { body: 'Use files.' })
    await memory.write(DESIGN_PATH, { body: 'Use color tokens.' })
    await memory.write('scenarios/code/wiki/outside-taste.md', { body: 'Use files.' })
    const tools = createMemoryToolset({
      memory,
      scenario: 'code',
      prefix: 'scenarios/code/taste',
      source: SOURCE,
      allowWrite: true,
    })

    expect(
      await tools.execute('memory_read', JSON.stringify({ path: DESIGN_PATH })),
    ).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
    expect(
      await tools.execute('memory_ls', JSON.stringify({ path: 'scenarios/design' })),
    ).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
    expect(
      await tools.execute('memory_ls', JSON.stringify({ path: 'scenarios/code/wiki' })),
    ).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
    expect(
      await tools.execute(
        'memory_write',
        JSON.stringify({ path: DESIGN_PATH, input: { body: 'outside' } }),
      ),
    ).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
    expect(
      await tools.execute(
        'memory_write',
        JSON.stringify({ path: 'scenarios/code/wiki/outside-prefix.md', input: { body: 'x' } }),
      ),
    ).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
    expect(await memory.read(DESIGN_PATH)).toMatchObject({
      success: true,
      data: { body: 'Use color tokens.' },
    })

    const listing = dataOf<MemoryOverview>(await tools.execute('memory_ls', '{}'))
    expect(listing.path).toBe('scenarios/code/taste')
    const found = dataOf<readonly MemoryLeaf[]>(
      await tools.execute('memory_search', JSON.stringify({ query: 'files' })),
    )
    expect(found.map((hit) => hit.path)).toEqual([PATH])

    expect(() => createMemoryToolset({ memory, scenario: 'Bad' })).toThrow()
    expect(() =>
      createMemoryToolset({ memory, scenario: 'code', allowWrite: true }),
    ).toThrow()
  })

  test('rejects malformed tool arguments and unknown tools', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const tools = createMemoryToolset({
      memory,
      scenario: 'code',
      source: SOURCE,
      allowWrite: true,
    })

    expect(await tools.execute('memory_read', 'not json')).toMatchObject({
      success: false,
      code: MEMORY_CODE.INVALID_INPUT,
    })
    expect(await tools.execute('memory_nope', '{}')).toMatchObject({
      success: false,
      code: MEMORY_CODE.INVALID_INPUT,
    })
    expect(
      await tools.execute('memory_write', JSON.stringify({ path: PATH, input: {} })),
    ).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
    expect(
      await tools.execute(
        'memory_write',
        JSON.stringify({
          path: PATH,
          input: { body: 'Use files.', source: SOURCE },
        }),
      ),
    ).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
    expect(await memory.read(PATH)).toMatchObject({
      success: false,
      code: MEMORY_CODE.NOT_FOUND,
    })
  })
})
