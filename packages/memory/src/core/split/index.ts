import { mkdir, rm, stat } from 'node:fs/promises'
import { MEMORY_CODE, MEMORY_RECORD_EXTENSION, MEMORY_SLUG } from '../../constants/index.ts'
import type {
  MemoryLeaf,
  MemoryResult,
  MemorySplitChild,
  MemorySplitOptions,
} from '../../types/index.ts'
import { buildFailureResult, messageOf, sha256, buildSuccessResult } from '../../utils/index.ts'
import { writeFileAtomic } from '../atomic.ts'
import { serializeMemoryFile } from '../format.ts'
import { resolveMemoryFilePath, parseMemoryPath } from '../paths.ts'
import { readMemory } from '../read/index.ts'

function findChildProblem(children: readonly MemorySplitChild[]): string | undefined {
  if (children.length < 2) {
    return 'split requires at least two children'
  }
  const slugs = new Set<string>()
  for (const child of children) {
    if (!MEMORY_SLUG.test(child.slug)) {
      return `invalid child slug: ${child.slug}`
    }
    if (slugs.has(child.slug)) {
      return `duplicate child slug: ${child.slug}`
    }
    slugs.add(child.slug)
  }
  return undefined
}

async function removeFolder(folder: string): Promise<void> {
  await rm(folder, { recursive: true, force: true }).catch(() => undefined)
}

/** Evolves a leaf into a folder of smaller leaves; the old leaf file is removed. */
export async function splitMemory(
  root: string,
  path: string,
  children: readonly MemorySplitChild[],
  options: MemorySplitOptions,
): Promise<MemoryResult<readonly MemoryLeaf[]>> {
  const pathInfo = parseMemoryPath(path)
  if (pathInfo === undefined) {
    return buildFailureResult<readonly MemoryLeaf[]>(
      MEMORY_CODE.INVALID_PATH,
      `invalid memory path: ${path}`,
    )
  }
  const problem = findChildProblem(children)
  if (problem !== undefined) {
    return buildFailureResult<readonly MemoryLeaf[]>(MEMORY_CODE.INVALID_INPUT, problem)
  }
  const folderRelative = pathInfo.path.slice(0, -MEMORY_RECORD_EXTENSION.length)
  const folderAbsolute = resolveMemoryFilePath(root, folderRelative)
  try {
    await stat(folderAbsolute)
    return buildFailureResult<readonly MemoryLeaf[]>(
      MEMORY_CODE.ALREADY_EXISTS,
      `memory folder ${folderRelative} already exists`,
    )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      return buildFailureResult<readonly MemoryLeaf[]>(MEMORY_CODE.WRITE_FAILED, messageOf(error))
    }
  }
  const existing = await readMemory(root, path)
  if (!existing.success) {
    return existing
  }
  if (existing.data.fingerprint !== options.expectedFingerprint) {
    return buildFailureResult<readonly MemoryLeaf[]>(
      MEMORY_CODE.CONFLICT,
      'fingerprint does not match the current file',
    )
  }
  const parent = existing.data
  const now = new Date().toISOString()
  const writes: { leaf: MemoryLeaf; text: string }[] = []
  for (const child of children) {
    const childPath = `${folderRelative}/${child.slug}${MEMORY_RECORD_EXTENSION}`
    const source = child.input.source ?? parent.source
    const supersedes = child.input.supersedes ?? parent.supersedes
    const leaf: MemoryLeaf = {
      path: childPath,
      scenario: parent.scenario,
      kind: parent.kind,
      when: child.input.when ?? parent.when,
      applies: child.input.applies ?? parent.applies,
      status: child.input.status ?? parent.status,
      archive: child.input.archive ?? parent.archive,
      author: child.input.author ?? parent.author,
      created: parent.created,
      updated: now,
      revision: 1,
      ...(supersedes !== undefined ? { supersedes } : {}),
      ...(source !== undefined ? { source } : {}),
      body: child.input.body,
      fingerprint: '',
      ...(parent.extra !== undefined ? { extra: parent.extra } : {}),
    }
    const text = serializeMemoryFile(leaf)
    writes.push({ leaf: { ...leaf, fingerprint: sha256(text) }, text })
  }
  try {
    await mkdir(folderAbsolute)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      return buildFailureResult<readonly MemoryLeaf[]>(
        MEMORY_CODE.ALREADY_EXISTS,
        `memory folder ${folderRelative} already exists`,
      )
    }
    return buildFailureResult<readonly MemoryLeaf[]>(MEMORY_CODE.WRITE_FAILED, messageOf(error))
  }
  try {
    for (const write of writes) {
      await writeFileAtomic(resolveMemoryFilePath(root, write.leaf.path), write.text)
    }
  } catch (error) {
    await removeFolder(folderAbsolute)
    return buildFailureResult<readonly MemoryLeaf[]>(MEMORY_CODE.WRITE_FAILED, messageOf(error))
  }
  try {
    await rm(resolveMemoryFilePath(root, path))
  } catch (error) {
    await removeFolder(folderAbsolute)
    return buildFailureResult<readonly MemoryLeaf[]>(MEMORY_CODE.WRITE_FAILED, messageOf(error))
  }
  return buildSuccessResult(writes.map((write) => write.leaf))
}
