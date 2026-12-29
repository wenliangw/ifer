/**
 * @ifer-ai/skills — read-only registry for built-in skills and their rule documents.
 *
 * Skills are listed by this package and loaded through `list()` and `read()`, so the
 * harness can expose a stable, user-visible catalog. Built-in skills ship with the
 * package and are marked non-editable; user-supplied skills can be added as another
 * source later.
 */

export { SKILL_CODE } from './constants/index.ts'
export { createSkills } from './core/index.ts'
export type {
  Skill,
  SkillCode,
  SkillResult,
  SkillRule,
  SkillSource,
  SkillSummary,
  Skills,
} from './types/index.ts'
