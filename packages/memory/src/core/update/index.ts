import { MEMORY_CODE } from '../../constants/index.ts'
import type {
  MemoryLeaf,
  MemoryResult,
  MemoryUpdateInput,
  MemoryUpdateOptions,
} from '../../types/index.ts'
import { buildFailureResult, messageOf, buildSuccessResult, sha256 } from '../../utils/index.ts'
import { writeFileAtomic } from '../atomic.ts'
import { serializeMemoryFile } from '../format.ts'
import { resolveMemoryFilePath } from '../paths.ts'
import { readMemory } from '../read/index.ts'

/** Patches an existing leaf; the expected fingerprint must match the current file. */
export async function updateMemory(
  root: string,
  path: string,
  input: MemoryUpdateInput,
  options: MemoryUpdateOptions,
): Promise<MemoryResult<MemoryLeaf>> {
  const existing = await readMemory(root, path)
  if (!existing.success) {
    return existing
  }
  if (existing.data.fingerprint !== options.expectedFingerprint) {
    return buildFailureResult<MemoryLeaf>(
      MEMORY_CODE.CONFLICT,
      'fingerprint does not match the current file',
    )
  }
  const updated: MemoryLeaf = {
    ...existing.data,
    when: input.when ?? existing.data.when,
    applies: input.applies ?? existing.data.applies,
    status: input.status ?? existing.data.status,
    archive: input.archive ?? existing.data.archive,
    author: input.author ?? existing.data.author,
    ...(input.supersedes !== undefined ? { supersedes: input.supersedes } : {}),
    ...(input.source !== undefined ? { source: input.source } : {}),
    body: input.body ?? existing.data.body,
    updated: new Date().toISOString(),
    revision: existing.data.revision + 1,
    fingerprint: '',
  }
  const text = serializeMemoryFile(updated)
  const fingerprint = sha256(text)
  try {
    await writeFileAtomic(resolveMemoryFilePath(root, path), text)
  } catch (error) {
    return buildFailureResult<MemoryLeaf>(MEMORY_CODE.WRITE_FAILED, messageOf(error))
  }
  return buildSuccessResult({ ...updated, fingerprint })
}
