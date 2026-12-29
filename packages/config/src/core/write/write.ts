import { CONFIG_CODE } from '../../constants/codes.ts'
import { writeConfig } from '../../file/file.ts'
import { segmentsOf } from '../../lookup/lookup.ts'
import { failure, reasonFrom, success } from '../result.ts'
import type { ConfigResult } from '../../types/config.ts'
import type { CoreContext } from '../../types/context.ts'

/**
 * Sets the value behind a dot path and writes the file back.
 *
 * Creates the file and its directory when missing, keeps hand-written comments and key
 * order, and replaces the file atomically. Validation of the value's shape is not part of
 * this call: run `check` when the result must satisfy a shape.
 *
 * A success result carries the written value and an info-level `CONFIG_SUCCESS` log. On
 * failure `data` is null and the code is the reason the write was refused.
 */
export function writeValue<T>(
  context: CoreContext,
  key: string,
  value: T,
): ConfigResult<T> {
  const path = segmentsOf(key)
  if (path === undefined) {
    return failure<T>(CONFIG_CODE.INVALID_PATH)
  }
  if (value === undefined) {
    return failure<T>(CONFIG_CODE.INVALID_VALUE)
  }
  const outcome = writeConfig(context.file, path, value)
  if (!outcome.ok) {
    return failure<T>(outcome.reason, reasonFrom(outcome.detail))
  }
  return success(value)
}