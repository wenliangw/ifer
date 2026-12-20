import { resolve } from 'node:path'
import { defaultConfigFile } from '../file/file.ts'
import type { CoreContext } from '../types/context.ts'

/** Resolves the file once so every method call sees the same absolute path. */
export function resolveContext(file?: string): CoreContext {
  return { file: resolve(file ?? defaultConfigFile()) }
}
