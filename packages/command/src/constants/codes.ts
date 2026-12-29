/**
 * Codes carried by command results and tool-level errors.
 *
 * They are machine identifiers: the host maps them to wording and decides what to show.
 */
export const COMMAND_CODE = {
  /** The command capability completed and produced a result. */
  SUCCESS: 'COMMAND_SUCCESS',
  /** The command capability itself failed unexpectedly. */
  INTERNAL_ERROR: 'COMMAND_INTERNAL_ERROR',
  /** The requested command name is not known. */
  UNKNOWN: 'COMMAND_UNKNOWN',
  /** The arguments are not valid JSON or do not match the command schema. */
  INVALID_ARGUMENTS: 'COMMAND_INVALID_ARGUMENTS',
  /** A path resolves outside the workspace root. */
  PATH_OUTSIDE: 'COMMAND_PATH_OUTSIDE',
  /** Reading a file failed. */
  READ_FAILED: 'COMMAND_READ_FAILED',
  /** Writing a file failed. */
  WRITE_FAILED: 'COMMAND_WRITE_FAILED',
  /** The bash process could not run or terminated abnormally. */
  EXEC_FAILED: 'COMMAND_EXEC_FAILED',
  /** The bash command exceeded its time limit. */
  TIMEOUT: 'COMMAND_TIMEOUT',
  /** The caller's AbortSignal canceled the command. */
  ABORTED: 'COMMAND_ABORTED',
} as const
