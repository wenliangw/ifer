import { fileURLToPath } from 'node:url'

/** Root directory of the built-in skill assets shipped with this package. */
export const SKILLS_ASSETS_ROOT = fileURLToPath(new URL('../../assets/', import.meta.url))

/** File name of a skill's entry document. */
export const SKILL_FILE_NAME = 'SKILL.md'

/** Directory under a skill that holds its rule documents. */
export const SKILL_RULES_DIRECTORY = 'rules'
