import { BUILTIN_SKILL_NAMES } from '../../constants/index.ts'
import type { SkillResult, SkillSummary } from '../../types/index.ts'
import { failureResult, successResult } from '../../utils/index.ts'
import { readSkill } from '../read/index.ts'

/** Lists every registered skill summary in registry order. */
export async function listSkills(): Promise<SkillResult<readonly SkillSummary[]>> {
  const summaries: SkillSummary[] = []
  for (const name of BUILTIN_SKILL_NAMES) {
    const result = await readSkill(name)
    if (!result.success) {
      return failureResult<readonly SkillSummary[]>(result.code, result.reason)
    }
    summaries.push({
      name: result.data.name,
      description: result.data.description,
      source: result.data.source,
      editable: result.data.editable,
    })
  }
  return successResult(summaries)
}
