import type { CommandResult } from './result.ts'

/** Names of the built-in commands. */
export type CommandName = 'read_file' | 'write_file' | 'bash'

/** One model-facing tool definition. */
export interface CommandDefinition {
  readonly name: CommandName
  readonly description: string
  /** JSON Schema describing the command arguments. */
  readonly parameters: Readonly<Record<string, unknown>>
}

/** Options for `createCommand`. */
export interface CommandOptions {
  /** Absolute workspace root; file operations and bash cwd stay inside it. */
  readonly root: string
}

/** Options for one `execute` call. */
export interface CommandExecuteOptions {
  /** Cancels a running command; bash is killed through the abort signal. */
  readonly signal?: AbortSignal
}

/** A command capability bound to one workspace root. */
export interface Command {
  /** Model-facing tool definitions for the built-in commands. */
  definitions(): readonly CommandDefinition[]
  /**
   * Runs one tool call. `argumentsText` is the raw JSON string from the model's tool call;
   * parsing and validation happen here. All expected command outcomes — including failed
   * commands, file errors, invalid arguments and timeouts — are returned as `success: true`
   * with structured data; `success: false` is reserved for unexpected program errors.
   */
  execute(
    name: string,
    argumentsText: string,
    options?: CommandExecuteOptions,
  ): Promise<CommandResult>
}
