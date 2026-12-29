import type { LogResult } from '@ifer-ai/logger/types'
import type { ConfigIssue } from './issue.ts'

/**
 * Result of `get` or `write`: the log half (code, logType, optional reason) joined with the
 * outcome. Success has `data: T` and the info-level `CONFIG_SUCCESS` code; failure has
 * `data: null` and an error-level `CONFIG_*` code.
 */
export type ConfigResult<T> =
  | (LogResult & { readonly success: true; readonly data: T })
  | (LogResult & { readonly success: false; readonly data: null })

/**
 * The configuration surface over one YAML file.
 *
 * Methods report failures as stable codes rather than text, and none of them decides who
 * may read or write; authorization and wording belong to the host.
 */
export interface Config {
  /**
   * Reads the value behind a dot path.
   *
   * A deep key walks into nested mappings and returns the leaf (`'llm.models.deepseek-chat.model'`), while a
   * shallow key returns the mapping itself (`'llm'`). Array indices are not part of the
   * path syntax.
   *
   * Fails with `CONFIG_INVALID_PATH` when the key is empty or has an empty segment,
   * `CONFIG_NOT_FOUND` when the key is absent, `CONFIG_NOT_A_MAPPING` when the walk meets
   * a non-mapping before reaching the key, and the file's own code when the file cannot
   * be read or parsed.
   */
  get<T>(key: string): ConfigResult<T>

  /**
   * Sets the value behind a dot path and writes the file back, returning the value it wrote.
   *
   * Creates the file and its directory when missing, preserves hand-written comments and
   * key order, and replaces the file atomically so a failed write leaves the old file
   * intact. Writes the same value twice without touching the file.
   *
   * Does not validate the value: call `check` when the result must satisfy a shape.
   * Rejects an empty or empty-segment key with `CONFIG_INVALID_PATH` and an undefined
   * value with `CONFIG_INVALID_VALUE`. Fails with `CONFIG_NOT_A_MAPPING` when a path
   * segment meets a non-mapping, and with the file's own code when the file cannot be
   * read or parsed; a failed write leaves the file unchanged.
   */
  write<T>(key: string, value: T): ConfigResult<T>

  /**
   * Validates the file's YAML syntax and top-level shape.
   *
   * Returns one issue per problem, and an empty list when the file is valid or absent.
   * Nothing else calls this method, including `write`.
   */
  check(): readonly ConfigIssue[]

  /**
   * Absolute path of the config file. Resolved once at construction and independent of
   * later working-directory changes; safe for file operations.
   */
  getAbsolutePath(): string

  /**
   * Absolute path of the directory that contains the config file; safe for operations on
   * sibling files.
   */
  getAbsoluteRoot(): string

  /**
   * Path of the config file relative to an explicit absolute base directory, such as a
   * workspace root. The base must be absolute; a relative base throws a TypeError because
   * it would silently depend on the working directory.
   *
   * The result may contain `..` when the file is outside the base.
   */
  getPathRelativeTo(base: string): string

  /** The config directory's own name, e.g. `.ifer`. Display only — not a filesystem path. */
  getRootName(): string

  /**
   * Short display path: the root name joined with the file name, e.g. `.ifer/config.yaml`.
   * Display only — never pass it to the filesystem. Only the last two segments are kept.
   */
  getDisplayPath(): string
}

/** What `createConfig` accepts. Everything is optional; nothing is read at construction. */
export interface CreateConfigOptions {
  /**
   * The YAML file to manage. Defaults to `~/.ifer/config.yaml`.
   *
   * A leading `~` or `~/` is expanded to the home directory. Any other relative path is
   * resolved against the working directory once, at construction.
   */
  readonly file?: string
}
