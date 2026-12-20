import type { LogType } from './entry.ts'

/**
 * Log metadata carried by an operation result: a stable code, an optional human-readable
 * detail, and the level a renderer should use.
 */
export interface LogResult {
  /** Stable code, e.g. `CONFIG_INVALID_PATH`. */
  readonly code: string
  /** Optional detail; typically the underlying library's message. */
  readonly reason?: string
  /** Level the renderer should use for this result. */
  readonly logType: LogType
}