import { stat } from 'node:fs/promises'
import { MEMORY_CODE } from '../../constants/index.ts'
import type { MemoryLeaf, MemoryResult, MemoryWriteInput } from '../../types/index.ts'
import { buildFailureResult, messageOf, sha256, buildSuccessResult } from '../../utils/index.ts'
import { writeFileAtomic } from '../atomic.ts'
import { serializeMemoryFile } from '../format.ts'
import { resolveMemoryFilePath, parseMemoryPath } from '../paths.ts'

/** Creates a new leaf at `path`; missing parent folders are created. */
export async function writeMemory(
  root: string,
  path: string,
  input: MemoryWriteInput,
): Promise<MemoryResult<MemoryLeaf>> {
  const pathInfo = parseMemoryPath(path)
  if (pathInfo === undefined) {
    return buildFailureResult<MemoryLeaf>(MEMORY_CODE.INVALID_PATH, `invalid memory path: ${path}`)
  }
  const file = resolveMemoryFilePath(root, path)
  try {
    await stat(file)
    return buildFailureResult<MemoryLeaf>(
      MEMORY_CODE.ALREADY_EXISTS,
      `memory ${path} already exists`,
    )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      return buildFailureResult<MemoryLeaf>(MEMORY_CODE.WRITE_FAILED, messageOf(error))
    }
  }
  const now = new Date().toISOString()
  const leaf: MemoryLeaf = {
    path: pathInfo.path,
    scenario: pathInfo.scenario,
    kind: pathInfo.kind,
    when: input.when ?? [],
    applies: input.applies ?? {},
    status: input.status ?? 'active',
    archive: input.archive ?? false,
    author: input.author ?? 'agent',
    created: now,
    updated: now,
    revision: 1,
    ...(input.supersedes !== undefined ? { supersedes: input.supersedes } : {}),
    ...(input.source !== undefined ? { source: input.source } : {}),
    body: input.body,
    fingerprint: '',
  }
  const text = serializeMemoryFile(leaf)
  const fingerprint = sha256(text)
  try {
    await writeFileAtomic(file, text)
  } catch (error) {
    return buildFailureResult<MemoryLeaf>(MEMORY_CODE.WRITE_FAILED, messageOf(error))
  }
  return buildSuccessResult({ ...leaf, fingerprint })
}
