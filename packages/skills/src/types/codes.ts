import type { SKILL_CODE } from '../constants/index.ts'

/** A stable code carried by a skill result. */
export type SkillCode = (typeof SKILL_CODE)[keyof typeof SKILL_CODE]
