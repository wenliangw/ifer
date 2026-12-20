import { checkFile } from './check/check.ts'
import { readValue } from './read/read.ts'
import { writeValue } from './write/write.ts'
import { resolveContext } from './context.ts'
import {
  absolutePathOf,
  absoluteRootOf,
  displayPathOf,
  relativePathTo,
  rootNameOf,
} from './path/path.ts'
import type { Config, CreateConfigOptions } from '../types/config.ts'

/**
 * Builds the config surface over one YAML file. Paths are resolved once here, so every
 * method call uses the same absolute file and the working directory has no later influence.
 */
export function createConfig(options: CreateConfigOptions = {}): Config {
  const context = resolveContext(options.file)

  return {
    get: (key) => readValue(context, key),
    write: (key, value) => writeValue(context, key, value),
    check: () => checkFile(context),
    getAbsolutePath: () => absolutePathOf(context),
    getAbsoluteRoot: () => absoluteRootOf(context),
    getPathRelativeTo: (base) => relativePathTo(context, base),
    getRootName: () => rootNameOf(context),
    getDisplayPath: () => displayPathOf(context),
  }
}