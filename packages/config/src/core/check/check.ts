import { readConfig } from '../../file/file.ts'
import type { ConfigIssue } from '../../types/issue.ts'
import type { CoreContext } from '../../types/context.ts'

/**
 * Validates the file's YAML syntax and top-level shape. Returns one issue per problem found
 * and an empty list when the file is valid or absent.
 */
export function checkFile(context: CoreContext): readonly ConfigIssue[] {
  const read = readConfig(context.file)
  if (read.ok) {
    return []
  }
  return [{ code: read.reason, detail: read.detail }]
}
