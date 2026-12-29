import { MEMORY_CODE } from '../constants/index.ts'
import type { MemoryRecord, MemoryResult, MemorySearchOptions } from '../types/index.ts'
import { failureResult, messageOf, successResult } from '../utils/index.ts'
import { scanMemory } from './store.ts'

/** Literal file-backed search over title, when and body; no semantic matching. */
export async function searchMemory(
  root: string,
  query: string,
  options: MemorySearchOptions = {},
): Promise<MemoryResult<readonly MemoryRecord[]>> {
  const trimmed = query.trim()
  if (trimmed.length === 0) {
    return failureResult<readonly MemoryRecord[]>(
      MEMORY_CODE.INVALID_INPUT,
      'query must be non-empty',
    )
  }
  const limit = options.limit
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 0)) {
    return failureResult<readonly MemoryRecord[]>(
      MEMORY_CODE.INVALID_INPUT,
      'limit must be a non-negative integer',
    )
  }
  const needle = options.caseSensitive === true ? trimmed : trimmed.toLowerCase()
  try {
    const scan = await scanMemory(root)
    const records = scan.records
      .filter((record) => {
        if (options.kinds !== undefined && !options.kinds.includes(record.kind)) {
          return false
        }
        if (options.statuses !== undefined && !options.statuses.includes(record.status)) {
          return false
        }
        const texts = [record.title, record.body, ...record.when]
        return texts.some((text) => {
          const candidate = options.caseSensitive === true ? text : text.toLowerCase()
          return candidate.includes(needle)
        })
      })
      .sort((left, right) => left.path.localeCompare(right.path))
    return successResult(limit === undefined ? records : records.slice(0, limit))
  } catch (error) {
    return failureResult<readonly MemoryRecord[]>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
}
