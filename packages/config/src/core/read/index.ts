import { CONFIG_CODE } from '../../constants/index.ts'
import { readConfig } from '../../file/index.ts'
import { getPath, segmentsOf } from '../../lookup/index.ts'
import { buildFailureResult, buildSuccessResult, reasonFrom } from '../result.ts'
import type { ConfigResult } from '../../types/index.ts'
import type { CoreContext } from '../../types/index.ts'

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
    return buildFailureResult<T>(CONFIG_CODE.INVALID_PATH)
  }
  const read = readConfig(context.file)
  if (!read.ok) {
    return buildFailureResult<T>(read.reason, reasonFrom(read.detail))
  }
  const found = getPath(read.data, key)
  if (!found.ok) {
    return buildFailureResult<T>(found.reason)
  }
  return buildSuccessResult(found.value as T)
}