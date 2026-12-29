/**
 * @ifer-ai/command — local file and bash tools bound to a workspace root.
 *
 * The package exposes model-facing tool definitions plus one executor. Expected tool
 * outcomes (including failed commands and file errors) are returned as success data;
 * only unexpected program errors set success false. The runtime serializes that data for
 * the model and owns logging, rendering and timing.
 */

export { COMMAND_CODE } from './constants/index.ts'
export { createCommand } from './core/index.ts'
export type {
  Command,
  CommandCode,
  CommandDefinition,
  CommandExecuteOptions,
  CommandName,
  CommandOptions,
  CommandResult,
} from './types/index.ts'
