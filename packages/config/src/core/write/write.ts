import { writeConfig } from '../../file/file.ts'
import { segmentsOf } from '../../lookup/lookup.ts'
import type { ConfigResult } from '../../types/config.ts'
import type { CoreContext } from '../types/context.ts'

/**
 * Sets the value behind a dot path and writes the file back.
 *
 * Creates the file and its directory when missing, keeps hand-written comments and key
 * order, and replaces the file atomically. Validation is not part of this call: run `check`
 * separately when the result must satisfy a shape.
 */
export function writeValue<T>(
  context: CoreContext,
  key: string,
  value: T,
): ConfigResult<T> {
  const outcome = writeConfig(context.file, segmentsOf(key), value)
  if (!outcome.ok) {
    return { success: false, reason: outcome.reason }
  }
  return { success: true, value }
}
