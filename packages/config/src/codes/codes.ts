/**
 * Reason codes for a failed `get` or `write`, and for an issue from `check`.
 *
 * They are machine identifiers, never prose: the host maps them to its own wording and its
 * own language. All codes are uppercase and prefixed with `CONFIG_`, so a host can read
 * them without knowing which package produced them.
 */
export const CONFIG_CODE = {
  /** The key does not exist at that path. */
  NOT_FOUND: 'CONFIG_NOT_FOUND',
  /** A segment of the path met a value that is not a mapping. */
  NOT_A_MAPPING: 'CONFIG_NOT_A_MAPPING',
  /** The file's YAML did not parse. */
  PARSE_FAILED: 'CONFIG_PARSE_FAILED',
  /** The file parsed, but its top level is not a mapping. */
  TOP_LEVEL_NOT_MAPPING: 'CONFIG_TOP_LEVEL_NOT_MAPPING',
  /** The file exists and could not be read. */
  FILE_UNREADABLE: 'CONFIG_FILE_UNREADABLE',
  /** The write itself failed; the file on disk is unchanged. */
  WRITE_FAILED: 'CONFIG_WRITE_FAILED',
} as const

export type ConfigCode = (typeof CONFIG_CODE)[keyof typeof CONFIG_CODE]
