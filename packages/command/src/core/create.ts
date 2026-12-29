import { COMMAND_DEFINITIONS } from '../constants/index.ts'
import { canonicalRoot } from './file/index.ts'
import type { Command, CommandOptions } from '../types/index.ts'
import { executeCommand } from './dispatch.ts'

/**
 * Creates a command capability over one workspace root. File paths and bash cwd are confined
 * to that root; path or root validation errors from this factory throw TypeError.
 */
export function createCommand(options: CommandOptions): Command {
  const root = canonicalRoot(options.root)
  return {
    definitions: () => COMMAND_DEFINITIONS,
    execute: (name, argumentsText, executeOptions) =>
      executeCommand(root, name, argumentsText, executeOptions),
  }
}
