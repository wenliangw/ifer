/**
 * @ifer-ai/command — local file and bash tools bound to a workspace root.
 *
 * The package exposes model-facing tool definitions plus one executor. Expected tool
 * outcomes (including failed commands and file errors) are returned as success data;
 * only unexpected program errors set success false. The runtime serializes that data for
 * the model and owns logging, rendering and timing.
 */

export { COMMAND_CODE } from './constants/codes.ts'
export { createCommand } from './core/create.ts'
export type {
  Command,
  CommandDefinition,
  CommandExecuteOptions,
  CommandName,
  CommandOptions,
} from './types/command.ts'
export type { CommandCode } from './types/codes.ts'
export type { CommandResult } from './types/result.ts'
