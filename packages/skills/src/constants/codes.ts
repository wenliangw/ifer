/**
 * Codes carried by a `SkillResult`.
 *
 * They are machine identifiers, never prose. All codes are uppercase and prefixed with
 * `SKILL_`, so a host can read them without knowing which package produced them.
 */
export const SKILL_CODE = {
  /** The operation succeeded. */
  SUCCESS: 'SKILL_SUCCESS',
  /** No skill with that name is registered. */
  NOT_FOUND: 'SKILL_NOT_FOUND',
  /** The skill file or its metadata is invalid. */
  INVALID: 'SKILL_INVALID',
  /** The skill asset exists and could not be read. */
  READ_FAILED: 'SKILL_READ_FAILED',
} as const
