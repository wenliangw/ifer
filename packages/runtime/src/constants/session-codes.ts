/**
 * Codes carried by a `SessionResult`.
 *
 * All codes are uppercase and prefixed with `SESSION_`.
 */
export const SESSION_CODE = {
  /** The session operation succeeded. */
  SUCCESS: 'SESSION_SUCCESS',
  /** The session id is not a valid session filename. */
  INVALID_ID: 'SESSION_INVALID_ID',
  /** The requested session was not found. */
  NOT_FOUND: 'SESSION_NOT_FOUND',
  /** The session file contains malformed or unsupported events. */
  CORRUPT: 'SESSION_CORRUPT',
  /** The session file could not be read. */
  READ_FAILED: 'SESSION_READ_FAILED',
  /** The session file could not be written. */
  WRITE_FAILED: 'SESSION_WRITE_FAILED',
} as const
