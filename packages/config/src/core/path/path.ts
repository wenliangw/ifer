import { basename, dirname, isAbsolute, relative } from 'node:path'
import type { CoreContext } from '../../types/context.ts'

/** Absolute path of the config file; safe for file operations. */
export function absolutePathOf(context: CoreContext): string {
  return context.file
}

/** Absolute path of the directory that contains the config file; safe for file operations. */
export function absoluteRootOf(context: CoreContext): string {
  return dirname(context.file)
}

/**
 * Path of the config file relative to an explicit absolute base directory, such as a
 * workspace root. A relative base is rejected: it would silently depend on the cwd.
 */
export function relativePathTo(context: CoreContext, base: string): string {
  if (!isAbsolute(base)) {
    throw new TypeError('base must be an absolute path')
  }
  return relative(base, context.file)
}

/** Directory name of the config file's directory, e.g. `.ifer`. Display only. */
export function rootNameOf(context: CoreContext): string {
  return basename(dirname(context.file))
}

/** Short display path `.ifer/config.yaml` — never pass it to the filesystem. */
export function displayPathOf(context: CoreContext): string {
  return relative(dirname(dirname(context.file)), context.file)
}