import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { MEMORY_CODE, createMemory } from '../src/index.ts'
import type { MemoryLeaf, MemoryResult } from '../src/index.ts'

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
})
