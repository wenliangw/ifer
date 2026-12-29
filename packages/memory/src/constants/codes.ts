/**
 * Codes carried by a `MemoryResult`.
 *
 * They are machine identifiers, never prose. All codes are uppercase and prefixed with
 * `MEMORY_`, so a host can read them without knowing which package produced them.
 */
export const MEMORY_CODE = {
  /** The operation succeeded. */
  SUCCESS: 'MEMORY_SUCCESS',
  /** The leaf path is not a valid tree path. */
  INVALID_PATH: 'MEMORY_INVALID_PATH',
  /** The write or split input is invalid. */
  INVALID_INPUT: 'MEMORY_INVALID_INPUT',
  /** The file exists, but its frontmatter or path-derived fields are invalid. */
  INVALID_RECORD: 'MEMORY_INVALID_RECORD',
  /** The requested leaf does not exist. */
  NOT_FOUND: 'MEMORY_NOT_FOUND',
  /** A leaf already exists at the target path. */
  ALREADY_EXISTS: 'MEMORY_ALREADY_EXISTS',
  /** The expected fingerprint did not match the current file. */
  CONFLICT: 'MEMORY_CONFLICT',
  /** The leaf exists and could not be read. */
  READ_FAILED: 'MEMORY_READ_FAILED',
  /** The write itself failed; the previous file is unchanged. */
  WRITE_FAILED: 'MEMORY_WRITE_FAILED',
} as const
