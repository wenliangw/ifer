import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { MEMORY_CODE, createMemory } from '../src/index.ts'
import type { MemoryResult, MemoryStatus, MemoryWriteInput } from '../src/index.ts'

function memoryRoot(): string {
  return mkdtempSync(join(tmpdir(), 'ifer-memory-'))
}

function sample(overrides: Partial<MemoryWriteInput> = {}): MemoryWriteInput {
  return {
    kind: 'decision',
    scope: 'scenario',
    scenario: 'code',
    title: 'Sample memory',
    body: '## Body\n\nSome content.',
    ...overrides,
  }
}

function dataOf<T>(result: MemoryResult<T>): T {
  if (!result.success) {
    throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
  }
  return result.data
}

describe('store', () => {
  test('writes, reads and lists prose records as files', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const written = await memory.write(
      sample({
        title: 'Use file truth',
        when: ['when choosing a storage layer'],
        applies: {
          scenarios: ['code'],
          nodes: ['planning'],
          tags: ['architecture'],
          enforcement: 'should',
        },
        source: { thread: 'thread-1', node: 'node-1', evidence: 'diff' },
      }),
    )
    const record = dataOf(written)

    expect(record.id).toMatch(/^mem_[0-9a-f]{12}$/)
    expect(record.path).toBe(`scenarios/code/records/decision/${record.id}.md`)
    expect(record.status).toBe('active')
    expect(record.author).toBe('agent')
    expect(record.archive).toBe(false)
    expect(record.revision).toBe(1)
    expect(record.fingerprint).toMatch(/^[0-9a-f]{64}$/)

    const fileText = readFileSync(join(root, record.path), 'utf8')
    expect(fileText).toContain('title: Use file truth')
    expect(fileText).toContain('Some content.')

    expect(await memory.read(record.id)).toEqual({
      success: true,
      data: record,
      code: MEMORY_CODE.SUCCESS,
      logType: 'info',
    })
    expect(dataOf(await memory.list())).toEqual([record])
    expect(await memory.check()).toEqual([])
  })

  test('stores project records under features/<project>', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const record = dataOf(
      await memory.write(sample({ scope: 'project', project: 'ifer', title: 'Project memory' })),
    )

    expect(record.path).toBe(`scenarios/code/features/ifer/records/decision/${record.id}.md`)
    expect(dataOf(await memory.read(record.id)).project).toBe('ifer')
  })

  test('rejects duplicate ids and invalid location fields', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    dataOf(await memory.write(sample({ id: 'mem_known' })))

    const duplicate = await memory.write(sample({ id: 'mem_known' }))
    expect(duplicate).toMatchObject({ success: false, code: MEMORY_CODE.ALREADY_EXISTS })

    const invalid = await memory.write(sample({ scenario: '../escape' }))
    expect(invalid).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
  })

  test('rejects the removed pending status', async () => {
    const memory = createMemory({ root: memoryRoot() })
    const result = await memory.write(
      sample({ status: 'pending' as unknown as MemoryStatus }),
    )
    expect(result).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
  })
})

describe('patch', () => {
  test('patches a record with fingerprint and revision checks', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const first = dataOf(await memory.write(sample({ title: 'Before', body: 'old body' })))

    const patched = await memory.patch(
      first.id,
      { title: 'After', body: 'new body' },
      { expectedFingerprint: first.fingerprint, expectedRevision: 1 },
    )
    const second = dataOf(patched)
    expect(second.title).toBe('After')
    expect(second.body).toBe('new body')
    expect(second.revision).toBe(2)
    expect(second.created).toBe(first.created)
    expect(second.fingerprint).not.toBe(first.fingerprint)
    expect(dataOf(await memory.read(first.id))).toEqual(second)

    const stale = await memory.patch(
      first.id,
      { title: 'Stale' },
      { expectedFingerprint: first.fingerprint, expectedRevision: 1 },
    )
    expect(stale).toMatchObject({ success: false, code: MEMORY_CODE.CONFLICT })
  })

  test('detects user edits that bypass revision bumps', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const original = dataOf(await memory.write(sample({ title: 'Manual edit target' })))
    const path = join(root, original.path)
    const edited = readFileSync(path, 'utf8').replace('Some content.', 'User changed this.')
    writeFileSync(path, edited)

    const conflict = await memory.patch(
      original.id,
      { title: 'Machine edit' },
      { expectedFingerprint: original.fingerprint },
    )
    expect(conflict).toMatchObject({ success: false, code: MEMORY_CODE.CONFLICT })

    const current = dataOf(await memory.read(original.id))
    expect(current.body).toContain('User changed this.')
    expect(current.fingerprint).not.toBe(original.fingerprint)

    const applied = await memory.patch(
      original.id,
      { title: 'Machine edit' },
      { expectedFingerprint: current.fingerprint },
    )
    expect(dataOf(applied).title).toBe('Machine edit')
  })
})

describe('check and malformed files', () => {
  test('reports malformed files and keeps valid records usable', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const valid = dataOf(await memory.write(sample({ title: 'Still readable' })))
    const invalidPath = join(root, 'scenarios/code/records/decision/mem_broken.md')
    mkdirSync(join(root, 'scenarios/code/records/decision'), { recursive: true })
    writeFileSync(invalidPath, '---\nid: mem_broken\nkind: decision\nscope: scenario\n')

    const issues = await memory.check()
    expect(issues).toHaveLength(1)
    expect(issues[0]?.path).toBe('scenarios/code/records/decision/mem_broken.md')
    expect(issues[0]?.reason.length).toBeGreaterThan(0)
    expect(dataOf(await memory.list()).map((record) => record.id)).toEqual([valid.id])
  })
})

describe('search', () => {
  test('searches title, when and body literally', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const a = dataOf(
      await memory.write(
        sample({ title: 'Cache policy', when: ['when reading configuration'], body: 'use files' }),
      ),
    )
    const b = dataOf(
      await memory.write(sample({ title: 'Other', body: 'A separate FILE search note' })),
    )
    dataOf(await memory.write(sample({ title: 'Unrelated', body: 'nothing here' })))

    expect(dataOf(await memory.search('cache')).map((record) => record.id)).toEqual([a.id])
    expect(dataOf(await memory.search('file search')).map((record) => record.id)).toEqual([b.id])
    expect(dataOf(await memory.search('READING CONFIGURATION')).map((record) => record.id)).toEqual(
      [a.id],
    )
    expect(dataOf(await memory.search('cache', { caseSensitive: true }))).toEqual([])
    expect(dataOf(await memory.search('e', { limit: 1 }))).toHaveLength(1)
  })

  test('rejects an empty query', async () => {
    const memory = createMemory({ root: memoryRoot() })
    expect(await memory.search('   ')).toMatchObject({
      success: false,
      code: MEMORY_CODE.INVALID_INPUT,
    })
  })
})

describe('route', () => {
  test('routes by scenario, node kind, tags and enforcement', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const must = dataOf(
      await memory.write(
        sample({
          title: 'Must rule',
          applies: { scenarios: ['code'], enforcement: 'must' },
        }),
      ),
    )
    const node = dataOf(
      await memory.write(
        sample({
          title: 'Planning rule',
          applies: { scenarios: ['code'], nodes: ['planning'], enforcement: 'should' },
        }),
      ),
    )
    const tag = dataOf(
      await memory.write(
        sample({
          title: 'Tag rule',
          applies: { scenarios: ['code'], tags: ['architecture'], enforcement: 'info' },
        }),
      ),
    )
    dataOf(
      await memory.write(
        sample({
          title: 'Other scenario',
          applies: { scenarios: ['design'], enforcement: 'must' },
        }),
      ),
    )
    dataOf(
      await memory.write(
        sample({
          title: 'Archived',
          applies: { scenarios: ['code'], nodes: ['planning'], enforcement: 'must' },
          archive: true,
        }),
      ),
    )
    dataOf(
      await memory.write(
        sample({
          title: 'Archive memory',
          applies: {},
        }),
      ),
    )

    const selected = dataOf(
      await memory.route({
        scenario: 'code',
        node: { kind: 'planning', tags: ['architecture'] },
      }),
    )
    expect(selected.map((record) => record.id)).toEqual([must.id, node.id, tag.id])
    expect(
      dataOf(
        await memory.route({
          scenario: 'code',
          node: { kind: 'implement', tags: ['architecture'] },
        }),
      ).map((record) => record.id),
    ).toEqual([must.id, tag.id])
  })
})

describe('root validation', () => {
  test('requires an absolute existing memory root', () => {
    expect(() => createMemory({ root: 'relative' })).toThrowError(TypeError)
    expect(() => createMemory({ root: join(memoryRoot(), 'missing') })).toThrowError(TypeError)
  })
})
