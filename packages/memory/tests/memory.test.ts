import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { MEMORY_CODE, createMemory } from '../src/index.ts'
import type { MemoryLeaf, MemoryOverview, MemoryResult } from '../src/index.ts'

function memoryRoot(): string {
  return mkdtempSync(join(tmpdir(), 'ifer-memory-tree-'))
}

function writeLeaf(root: string, path: string, frontmatter: string, body = '## Body\n'): void {
  mkdirSync(join(root, dirname(path)), { recursive: true })
  writeFileSync(join(root, path), `---\n${frontmatter.trim()}\n---\n${body}`)
}

function leafOf(result: MemoryResult<MemoryLeaf>): MemoryLeaf {
  if (!result.success) {
    throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
  }
  return result.data
}

function leavesOf(result: MemoryResult<readonly MemoryLeaf[]>): readonly MemoryLeaf[] {
  if (!result.success) {
    throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
  }
  return result.data
}

function overviewOf(result: MemoryResult<MemoryOverview>): MemoryOverview {
  if (!result.success) {
    throw new Error(`expected success, got ${result.code}: ${result.reason ?? ''}`)
  }
  return result.data
}

const COMMON_FRONTMATTER = `author: agent
created: 2026-12-29T00:00:00.000Z
updated: 2026-12-29T00:00:00.000Z
revision: 1
status: active
archive: false`

describe('memory tree', () => {
  test('reads a leaf with scenario and kind derived from its path', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const path = 'scenarios/code/taste/code-development-norms.md'
    writeLeaf(
      root,
      path,
      `${COMMON_FRONTMATTER}
when:
  - when writing code
applies:
  scenarios: [code]
  nodes: [implement]
  tags: [style]
  enforcement: should`,
      '## Norms\n\nUse files.',
    )

    const leaf = leafOf(await memory.read(path))
    expect(leaf.path).toBe(path)
    expect(leaf.scenario).toBe('code')
    expect(leaf.kind).toBe('taste')
    expect(leaf.when).toEqual(['when writing code'])
    expect(leaf.applies).toEqual({
      scenarios: ['code'],
      nodes: ['implement'],
      tags: ['style'],
      enforcement: 'should',
    })
    expect(leaf.status).toBe('active')
    expect(leaf.archive).toBe(false)
    expect(leaf.author).toBe('agent')
    expect(leaf.revision).toBe(1)
    expect(leaf.body).toBe('## Norms\n\nUse files.')
    expect(leaf.fingerprint).toMatch(/^[0-9a-f]{64}$/)
    expect(leaf).not.toHaveProperty('id')
    expect(leaf).not.toHaveProperty('title')
    expect(leaf).not.toHaveProperty('scope')
    expect(leaf).not.toHaveProperty('project')
  })

  test('supports nested areas and the wiki kind, and lists leaves sorted by path', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const parent = 'scenarios/code/taste/code-development-norms.md'
    const child = 'scenarios/code/taste/code-development-norms/component-development-norms.md'
    const wiki = 'scenarios/code/wiki/project-facts.md'
    writeLeaf(root, parent, COMMON_FRONTMATTER)
    writeLeaf(root, child, COMMON_FRONTMATTER)
    writeLeaf(root, wiki, COMMON_FRONTMATTER)

    const childLeaf = leafOf(await memory.read(child))
    expect(childLeaf.scenario).toBe('code')
    expect(childLeaf.kind).toBe('taste')
    expect(childLeaf.path).toBe(child)

    const wikiLeaf = leafOf(await memory.read(wiki))
    expect(wikiLeaf.kind).toBe('wiki')

    const paths = leavesOf(await memory.list()).map((leaf) => leaf.path)
    expect(paths).toEqual([wiki, child, parent].sort())
  })

  test('reports empty folders through leaf paths without folder records', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    mkdirSync(join(root, 'scenarios/code/taste/empty-folder'), { recursive: true })

    expect(leavesOf(await memory.list())).toEqual([])
    expect(await memory.check()).toEqual([])
  })

  test('returns invalid path and missing file codes', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const invalid = await memory.read('scenarios/code/taste/NotSlug.md')
    expect(invalid).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_PATH })

    const missing = await memory.read('scenarios/code/taste/missing.md')
    expect(missing).toMatchObject({ success: false, code: MEMORY_CODE.NOT_FOUND })

    const wrongKind = await memory.read('scenarios/code/not-a-kind/leaf.md')
    expect(wrongKind).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_PATH })
  })

  test('checks invalid paths and frontmatter, while list skips invalid leaves', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const validPath = 'scenarios/code/taste/valid.md'
    writeLeaf(root, validPath, COMMON_FRONTMATTER)
    writeLeaf(root, 'scenarios/code/taste/NotSlug.md', COMMON_FRONTMATTER)
    writeLeaf(
      root,
      'scenarios/code/taste/derived-field.md',
      `${COMMON_FRONTMATTER}\nid: mem_old`,
    )

    const issues = await memory.check()
    expect(issues.map((issue) => issue.path)).toEqual([
      'scenarios/code/taste/NotSlug.md',
      'scenarios/code/taste/derived-field.md',
    ])
    expect(issues.every((issue) => issue.reason.length > 0)).toBe(true)
    expect(leavesOf(await memory.list()).map((leaf) => leaf.path)).toEqual([validPath])

    const derived = await memory.read('scenarios/code/taste/derived-field.md')
    expect(derived).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_RECORD })
  })

  test('requires an absolute existing memory root', () => {
    expect(() => createMemory({ root: 'relative' })).toThrowError(TypeError)
    expect(() => createMemory({ root: join(memoryRoot(), 'missing') })).toThrowError(TypeError)
  })

  test('writes a leaf with path-derived identity and defaults', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const path = 'scenarios/code/wiki/project-facts.md'
    const created = leafOf(await memory.write(path, { body: '## Facts\n' }))

    expect(created.path).toBe(path)
    expect(created.scenario).toBe('code')
    expect(created.kind).toBe('wiki')
    expect(created.status).toBe('active')
    expect(created.archive).toBe(false)
    expect(created.author).toBe('agent')
    expect(created.revision).toBe(1)
    expect(created.when).toEqual([])
    expect(created.applies).toEqual({})
    expect(created.created).toBe(created.updated)
    expect(created.fingerprint).toMatch(/^[0-9a-f]{64}$/)
    expect(created).not.toHaveProperty('id')
    expect(leafOf(await memory.read(path))).toEqual(created)
  })

  test('writes nested leaves and rejects duplicates and invalid paths', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const path = 'scenarios/code/taste/code-development-norms/component-development-norms.md'
    const created = leafOf(
      await memory.write(path, {
        when: ['when writing components'],
        applies: { scenarios: ['code'], nodes: ['review'] },
        author: 'user',
        body: '## Norms\n',
      }),
    )

    expect(created.path).toBe(path)
    expect(created.scenario).toBe('code')
    expect(created.kind).toBe('taste')
    expect(created.when).toEqual(['when writing components'])
    expect(created.applies).toEqual({ scenarios: ['code'], nodes: ['review'] })
    expect(created.author).toBe('user')

    const duplicate = await memory.write(path, { body: 'again' })
    expect(duplicate).toMatchObject({ success: false, code: MEMORY_CODE.ALREADY_EXISTS })

    const invalid = await memory.write('scenarios/code/taste/NotSlug.md', { body: 'x' })
    expect(invalid).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_PATH })

    const missing = await memory.update(
      'scenarios/code/taste/missing.md',
      { body: 'x' },
      { expectedFingerprint: 'x' },
    )
    expect(missing).toMatchObject({ success: false, code: MEMORY_CODE.NOT_FOUND })
  })

  test('updates a leaf with fingerprint protection', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const path = 'scenarios/code/taste/code-development-norms.md'
    const created = leafOf(await memory.write(path, { body: 'one' }))
    const updated = leafOf(
      await memory.update(
        path,
        { body: 'two', status: 'retired' },
        { expectedFingerprint: created.fingerprint },
      ),
    )

    expect(updated.revision).toBe(2)
    expect(updated.created).toBe(created.created)
    expect(updated.body).toBe('two')
    expect(updated.status).toBe('retired')
    expect(updated.author).toBe(created.author)
    expect(updated.fingerprint).not.toBe(created.fingerprint)
    expect(leafOf(await memory.read(path))).toEqual(updated)
  })

  test('rejects an update after a manual edit and accepts a retry with the new fingerprint', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const path = 'scenarios/code/taste/code-development-norms.md'
    await memory.write(path, { body: 'one' })
    const before = leafOf(await memory.read(path))
    const file = join(root, path)
    writeFileSync(file, readFileSync(file, 'utf8').replace('one', 'user edit'))

    const conflict = await memory.update(
      path,
      { body: 'agent edit' },
      { expectedFingerprint: before.fingerprint },
    )
    expect(conflict).toMatchObject({ success: false, code: MEMORY_CODE.CONFLICT })

    const after = leafOf(await memory.read(path))
    expect(after.body).toContain('user edit')
    expect(after.fingerprint).not.toBe(before.fingerprint)

    const retried = leafOf(
      await memory.update(
        path,
        { body: 'agent edit' },
        { expectedFingerprint: after.fingerprint },
      ),
    )
    expect(retried.body).toBe('agent edit')
    expect(retried.revision).toBe(2)
  })

  test('evolves a leaf into a folder and removes the old leaf', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const path = 'scenarios/code/taste/code-development-norms.md'
    const parent = leafOf(
      await memory.write(path, {
        when: ['when writing code'],
        applies: { scenarios: ['code'], nodes: ['implement'] },
        author: 'user',
        source: { thread: 'thread-1', node: 'node-1' },
        body: 'parent body',
      }),
    )

    const children = leavesOf(
      await memory.split(
        path,
        [
          {
            slug: 'component-development-norms',
            input: { body: '## Component\n', when: ['when writing components'] },
          },
          { slug: 'design-language-norms', input: { body: '## Design\n' } },
        ],
        { expectedFingerprint: parent.fingerprint },
      ),
    )

    expect(children.map((leaf) => leaf.path)).toEqual([
      'scenarios/code/taste/code-development-norms/component-development-norms.md',
      'scenarios/code/taste/code-development-norms/design-language-norms.md',
    ])
    const component = children[0]
    const design = children[1]
    if (component === undefined || design === undefined) {
      throw new Error('expected two split children')
    }
    expect(component.scenario).toBe('code')
    expect(component.kind).toBe('taste')
    expect(component.when).toEqual(['when writing components'])
    expect(component.applies).toEqual(parent.applies)
    expect(component.author).toBe('user')
    expect(component.source).toEqual(parent.source)
    expect(component.created).toBe(parent.created)
    expect(component.revision).toBe(1)
    expect(component.body).toBe('## Component\n')

    expect(design.when).toEqual(parent.when)
    expect(design.applies).toEqual(parent.applies)
    expect(design.source).toEqual(parent.source)
    expect(design.created).toBe(parent.created)
    expect(design.revision).toBe(1)
    expect(design.body).toBe('## Design\n')

    expect(await memory.read(path)).toMatchObject({
      success: false,
      code: MEMORY_CODE.NOT_FOUND,
    })
    expect(await memory.check()).toEqual([])
    expect(leavesOf(await memory.list()).map((leaf) => leaf.path)).toEqual(
      children.map((leaf) => leaf.path).sort(),
    )
  })

  test('rejects invalid or conflicting splits without touching the parent', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const path = 'scenarios/code/taste/code-development-norms.md'
    const parent = leafOf(await memory.write(path, { body: 'parent' }))

    const one = await memory.split(
      path,
      [{ slug: 'only-child', input: { body: 'x' } }],
      { expectedFingerprint: parent.fingerprint },
    )
    expect(one).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })

    const duplicate = await memory.split(
      path,
      [
        { slug: 'same', input: { body: 'x' } },
        { slug: 'same', input: { body: 'y' } },
      ],
      { expectedFingerprint: parent.fingerprint },
    )
    expect(duplicate).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })

    const badSlug = await memory.split(
      path,
      [
        { slug: 'NotSlug', input: { body: 'x' } },
        { slug: 'ok', input: { body: 'y' } },
      ],
      { expectedFingerprint: parent.fingerprint },
    )
    expect(badSlug).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })

    const conflict = await memory.split(
      path,
      [
        { slug: 'a', input: { body: 'x' } },
        { slug: 'b', input: { body: 'y' } },
      ],
      { expectedFingerprint: 'stale' },
    )
    expect(conflict).toMatchObject({ success: false, code: MEMORY_CODE.CONFLICT })
    expect(leafOf(await memory.read(path))).toEqual(parent)

    mkdirSync(join(root, 'scenarios/code/taste/code-development-norms'), { recursive: true })
    const occupied = await memory.split(
      path,
      [
        { slug: 'a', input: { body: 'x' } },
        { slug: 'b', input: { body: 'y' } },
      ],
      { expectedFingerprint: parent.fingerprint },
    )
    expect(occupied).toMatchObject({ success: false, code: MEMORY_CODE.ALREADY_EXISTS })
    expect(leafOf(await memory.read(path))).toEqual(parent)
  })


  test('lists leaves under an optional folder prefix', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const taste = 'scenarios/code/taste/area-a.md'
    const nested = 'scenarios/code/taste/area-group/area-b.md'
    const wiki = 'scenarios/code/wiki/area-c.md'
    writeLeaf(root, taste, COMMON_FRONTMATTER)
    writeLeaf(root, nested, COMMON_FRONTMATTER)
    writeLeaf(root, wiki, COMMON_FRONTMATTER)

    expect(leavesOf(await memory.list('scenarios/code/taste')).map((leaf) => leaf.path)).toEqual(
      [taste, nested].sort(),
    )
    expect(leavesOf(await memory.list('scenarios/code/taste/area-group')).map((leaf) => leaf.path)).toEqual([
      nested,
    ])
    expect(leavesOf(await memory.list('scenarios/code/taste/missing'))).toEqual([])

    const invalid = await memory.list('scenarios/code/taste/NotSlug')
    expect(invalid).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_PATH })
  })


  test('searches literals within one scenario and optional folder prefix', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const active = 'scenarios/code/taste/component-development-norms.md'
    const retired = 'scenarios/code/taste/retired-component.md'
    await memory.write(active, {
      when: ['when writing components'],
      body: 'Component boundaries use public interfaces.',
    })
    await memory.write(retired, { body: 'Component legacy rule.', status: 'retired' })
    await memory.write('scenarios/code/wiki/project-facts.md', { body: 'The project uses pnpm.' })
    await memory.write('scenarios/design/taste/component-development-norms.md', {
      body: 'Component color tokens.',
    })

    expect(
      leavesOf(await memory.search('component', { scenario: 'code' })).map((leaf) => leaf.path),
    ).toEqual([active, retired].sort())
    expect(
      leavesOf(
        await memory.search('component', { scenario: 'code', statuses: ['active'] }),
      ).map((leaf) => leaf.path),
    ).toEqual([active])
    expect(
      leavesOf(
        await memory.search('component', {
          scenario: 'code',
          prefix: 'scenarios/code/taste',
          limit: 1,
        }),
      ).map((leaf) => leaf.path),
    ).toEqual([active])
    expect(
      leavesOf(
        await memory.search('pnpm', {
          scenario: 'code',
          prefix: 'scenarios/code/taste',
        }),
      ),
    ).toEqual([])

    const invalid = await memory.search('component', { scenario: 'Bad' })
    expect(invalid).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_INPUT })
  })

  test('routes active leaves by scenario, node kind, tags, and priority', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    const must = 'scenarios/code/taste/must-rule.md'
    const should = 'scenarios/code/taste/should-rule.md'
    const style = 'scenarios/code/taste/style-tag.md'
    await memory.write(must, {
      applies: { scenarios: ['code'], nodes: ['implement'], enforcement: 'must' },
      body: 'must',
    })
    await memory.write(should, {
      applies: { nodes: ['implement'], enforcement: 'should' },
      body: 'should',
    })
    await memory.write(style, {
      applies: { tags: ['style'], enforcement: 'info' },
      body: 'style',
    })
    await memory.write('scenarios/code/taste/other-node.md', {
      applies: { nodes: ['review'], enforcement: 'should' },
      body: 'review',
    })
    await memory.write('scenarios/code/taste/wrong-scenario.md', {
      applies: { scenarios: ['design'], nodes: ['implement'], enforcement: 'should' },
      body: 'wrong scenario',
    })
    await memory.write('scenarios/code/taste/archived.md', {
      applies: { nodes: ['implement'], enforcement: 'should' },
      archive: true,
      body: 'archived',
    })
    await memory.write('scenarios/code/taste/empty-applies.md', { applies: {}, body: 'empty' })
    await memory.write('scenarios/design/taste/design-rule.md', {
      applies: { nodes: ['implement'], enforcement: 'should' },
      body: 'design',
    })

    expect(
      leavesOf(
        await memory.route({
          scenario: 'code',
          node: { kind: 'implement', tags: ['style'] },
        }),
      ).map((leaf) => leaf.path),
    ).toEqual([must, should, style])
    expect(
      leavesOf(
        await memory.route({
          scenario: 'code',
          prefix: 'scenarios/code/taste',
          node: { kind: 'implement', tags: ['style'] },
        }),
      ).map((leaf) => leaf.path),
    ).toEqual([must, should, style])
    expect(
      leavesOf(
        await memory.route({
          scenario: 'code',
          prefix: 'scenarios/code/wiki',
          node: { kind: 'implement' },
        }),
      ),
    ).toEqual([])
  })


  test('overviews immediate folders and leaf summaries without bodies', async () => {
    const root = memoryRoot()
    const memory = createMemory({ root })
    await memory.write('scenarios/code/taste/design-language-norms.md', { body: 'design' })
    await memory.write('scenarios/code/taste/retired-rule.md', {
      body: 'retired',
      status: 'retired',
    })
    await memory.write('scenarios/code/taste/code-development-norms/component-development-norms.md', {
      body: 'component',
    })
    await memory.write('scenarios/code/wiki/project-facts.md', { body: 'facts' })
    await memory.write('scenarios/design/taste/design-rule.md', { body: 'design scenario' })

    const rootOverview = overviewOf(await memory.overview())
    expect(rootOverview.path).toBe('scenarios')
    expect(rootOverview.folders.map((folder) => folder.path)).toEqual([
      'scenarios/code',
      'scenarios/design',
    ])
    expect(rootOverview.leaves).toEqual([])

    const scenarioOverview = overviewOf(await memory.overview('scenarios/code'))
    expect(scenarioOverview.folders.map((folder) => folder.path)).toEqual([
      'scenarios/code/taste',
      'scenarios/code/wiki',
    ])
    expect(scenarioOverview.leaves).toEqual([])

    const tasteOverview = overviewOf(await memory.overview('scenarios/code/taste'))
    expect(tasteOverview.folders.map((folder) => folder.path)).toEqual([
      'scenarios/code/taste/code-development-norms',
    ])
    expect(tasteOverview.leaves.map((leaf) => leaf.path)).toEqual([
      'scenarios/code/taste/design-language-norms.md',
      'scenarios/code/taste/retired-rule.md',
    ])
    const retired = tasteOverview.leaves.find((leaf) => leaf.name === 'retired-rule')
    expect(retired).toMatchObject({ kind: 'taste', status: 'retired', archive: false })
    expect(tasteOverview.leaves[0]).not.toHaveProperty('body')

    const areaOverview = overviewOf(
      await memory.overview('scenarios/code/taste/code-development-norms'),
    )
    expect(areaOverview.leaves.map((leaf) => leaf.path)).toEqual([
      'scenarios/code/taste/code-development-norms/component-development-norms.md',
    ])

    const missing = overviewOf(await memory.overview('scenarios/code/taste/missing'))
    expect(missing).toEqual({ path: 'scenarios/code/taste/missing', folders: [], leaves: [] })

    const invalid = await memory.overview('scenarios/code/taste/NotSlug')
    expect(invalid).toMatchObject({ success: false, code: MEMORY_CODE.INVALID_PATH })
  })

})
