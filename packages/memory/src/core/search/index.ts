import { MEMORY_CODE } from '../../constants/index.ts'
import type { MemoryLeaf, MemoryResult, MemorySearchOptions } from '../../types/index.ts'
import { buildFailureResult, buildSuccessResult } from '../../utils/index.ts'
import { listMemory } from '../list/index.ts'
import { resolveMemoryScopePrefix } from '../scope.ts'

function describeMemoryPath(path: string): string {
  return path.split('/').slice(3).join(' ').replace(/\.md$/, '')
}

/** Literal search over the path description, body, and `when`, scoped to one scenario. */
export async function searchMemory(
  root: string,
  query: string,
  options: MemorySearchOptions,
): Promise<MemoryResult<readonly MemoryLeaf[]>> {
  const trimmed = query.trim()
  if (trimmed.length === 0) {
    return buildFailureResult<readonly MemoryLeaf[]>(MEMORY_CODE.INVALID_INPUT, 'query must be non-empty')
  }
  const prefix = resolveMemoryScopePrefix(options.scenario, options.prefix)
  if (prefix === undefined) {
    return buildFailureResult<readonly MemoryLeaf[]>(
      MEMORY_CODE.INVALID_INPUT,
      'invalid scenario or prefix',
    )
  }
  const limit = options.limit
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 0)) {
    return buildFailureResult<readonly MemoryLeaf[]>(
      MEMORY_CODE.INVALID_INPUT,
      'limit must be a non-negative integer',
    )
  }
  const listed = await listMemory(root, prefix)
  if (!listed.success) {
    return buildFailureResult<readonly MemoryLeaf[]>(listed.code, listed.reason)
  }
  const needle = options.caseSensitive === true ? trimmed : trimmed.toLowerCase()
  const leaves = listed.data
    .filter((leaf) => {
      if (leaf.scenario !== options.scenario) {
        return false
      }
      if (options.kinds !== undefined && !options.kinds.includes(leaf.kind)) {
        return false
      }
      if (options.statuses !== undefined && !options.statuses.includes(leaf.status)) {
        return false
      }
      const texts = [describeMemoryPath(leaf.path), leaf.body, ...leaf.when]
      return texts.some((text) => {
        const candidate = options.caseSensitive === true ? text : text.toLowerCase()
        return candidate.includes(needle)
      })
    })
    .sort((left, right) => left.path.localeCompare(right.path))
  return buildSuccessResult(limit === undefined ? leaves : leaves.slice(0, limit))
}
