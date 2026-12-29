import { CONFIG_CODE } from '../../constants/codes.ts'
import { readConfig } from '../../file/file.ts'
import { getPath, segmentsOf } from '../../lookup/lookup.ts'
import { failure, reasonFrom, success } from '../result.ts'
import type { ConfigResult } from '../../types/config.ts'
import type { CoreContext } from '../../types/context.ts'

/**
 * Reads the value behind a dot path. A deep key walks into nested mappings and returns the
 * leaf; a shallow key returns the mapping itself.
 *
 * A success result carries the value and an info-level `CONFIG_SUCCESS` log. On failure
 * `data` is null and the code is `CONFIG_INVALID_PATH`, `CONFIG_NOT_FOUND`,
 * `CONFIG_NOT_A_MAPPING`, or the file's own failure code.
 */
export function readValue<T>(context: CoreContext, key: string): ConfigResult<T> {
  if (segmentsOf(key) === undefined) {
    return failure<T>(CONFIG_CODE.INVALID_PATH)
  }
  const read = readConfig(context.file)
  if (!read.ok) {
    return failure<T>(read.reason, reasonFrom(read.detail))
  }
  const found = getPath(read.data, key)
  if (!found.ok) {
    return failure<T>(found.reason)
  }
  return success(found.value as T)
}