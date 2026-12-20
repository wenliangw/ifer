import { basename, dirname, relative } from 'node:path'
import type { CoreContext } from '../../types/context.ts'

/** The config directory's own name, e.g. `.ifer`. */
export function rootOf(context: CoreContext): string {
  return basename(dirname(context.file))
}

/** The config file's absolute path, ready to open or report. */
export function absolutePathOf(context: CoreContext): string {
  return context.file
}

/**
 * The config file's path relative to the directory that holds its own directory, so a file
 * under `.ifer/` reads `.ifer/config.yaml` rather than a path climbing out of the cwd.
 */
export function relativePathOf(context: CoreContext): string {
  return relative(dirname(dirname(context.file)), context.file)
}
