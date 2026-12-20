import { CONFIG_CODE } from '../../codes/codes.ts'
import { readConfig } from '../../file/file.ts'
import { getPath, segmentsOf } from '../../lookup/lookup.ts'
import type { ConfigResult } from '../../types/config.ts'
import type { CoreContext } from '../types/context.ts'

/**
 * Reads the value behind a dot path. A deep key walks into nested mappings and returns the
 * leaf; a shallow key returns the mapping itself.
 *
 * Returns `CONFIG_NOT_FOUND` when the key is absent, `CONFIG_NOT_A_MAPPING` when the walk
 * meets a non-mapping before reaching the key, and the file's own failure code when the
 * file cannot be parsed.
 */
export function readValue<T>(context: CoreContext, key: string): ConfigResult<T> {
  if (segmentsOf(key) === undefined) {
    return { success: false, reason: CONFIG_CODE.INVALID_PATH }
  }
  const read = readConfig(context.file)
  if (!read.ok) {
    return { success: false, reason: read.reason }
  }
  const found = getPath(read.data, key)
  if (!found.ok) {
    return { success: false, reason: found.reason }
  }
  return { success: true, value: found.value as T }
}
