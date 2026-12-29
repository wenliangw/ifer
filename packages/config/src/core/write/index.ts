import { CONFIG_CODE } from '../../constants/index.ts'
import { writeConfig } from '../../file/index.ts'
import { segmentsOf } from '../../lookup/index.ts'
import { buildFailureResult, buildSuccessResult, reasonFrom } from '../result.ts'
import type { ConfigResult } from '../../types/index.ts'
import type { CoreContext } from '../../types/index.ts'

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
    return buildFailureResult<T>(CONFIG_CODE.INVALID_PATH)
  }
  if (value === undefined) {
    return buildFailureResult<T>(CONFIG_CODE.INVALID_VALUE)
  }
  const outcome = writeConfig(context.file, path, value)
  if (!outcome.ok) {
    return buildFailureResult<T>(outcome.reason, reasonFrom(outcome.detail))
  }
  return buildSuccessResult(value)
}