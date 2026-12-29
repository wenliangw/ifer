import type { SkillResult } from './result.ts'
import type { Skill, SkillSummary } from './skill.ts'

/** Read-only view of the registered skills. */
export interface Skills {
  /** Lists every registered skill, in registry order. */
  list(): Promise<SkillResult<readonly SkillSummary[]>>
  /** Reads one skill, including its rule documents. */
  read(name: string): Promise<SkillResult<Skill>>
}
