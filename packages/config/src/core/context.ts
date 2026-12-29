import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { resolveDefaultConfigFile } from '../file/index.ts'
import type { CoreContext } from '../types/index.ts'

/** Expands a leading `~` or `~/` to the home directory; other paths pass through. */
function expandHome(file: string): string {
  if (file === '~') {
    return homedir()
  }
  if (file.startsWith('~/') || file.startsWith('~\\')) {
    return join(homedir(), file.slice(2))
  }
  return file
}

/** Resolves the file once so every method call sees the same absolute path. */
export function resolveContext(file?: string): CoreContext {
  return { file: resolve(expandHome(file ?? resolveDefaultConfigFile())) }
}
