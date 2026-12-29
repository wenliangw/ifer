import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  BUILTIN_SKILL_NAMES,
  SKILL_CODE,
  SKILL_FILE_NAME,
  SKILL_RULES_DIRECTORY,
  SKILLS_ASSETS_ROOT,
} from '../../constants/index.ts'
import type { Skill, SkillResult, SkillRule } from '../../types/index.ts'
import { buildFailureResult, messageOf, buildSuccessResult } from '../../utils/index.ts'
import { parseSkillDocument } from '../format.ts'

async function collectRules(
  directory: string,
  relative: string,
  rules: SkillRule[],
): Promise<void> {
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return
    }
    throw error
  }
  entries.sort((left, right) => left.name.localeCompare(right.name))
  for (const entry of entries) {
    if (entry.isSymbolicLink()) {
      continue
    }
    const path = `${relative}/${entry.name}`
    if (entry.isDirectory()) {
      await collectRules(join(directory, entry.name), path, rules)
      continue
    }
    if (entry.isFile() && entry.name.endsWith('.md')) {
      rules.push({ path, content: await readFile(join(directory, entry.name), 'utf8') })
    }
  }
}

/** Reads one built-in skill and its rule documents. */
export async function readSkill(name: string): Promise<SkillResult<Skill>> {
  if (!(BUILTIN_SKILL_NAMES as readonly string[]).includes(name)) {
    return buildFailureResult<Skill>(SKILL_CODE.NOT_FOUND, `skill ${name} was not found`)
  }
  const folder = join(SKILLS_ASSETS_ROOT, name)
  let text: string
  try {
    text = await readFile(join(folder, SKILL_FILE_NAME), 'utf8')
  } catch (error) {
    return buildFailureResult<Skill>(SKILL_CODE.READ_FAILED, messageOf(error))
  }
  const parsed = parseSkillDocument(text, name)
  if (!parsed.ok) {
    return buildFailureResult<Skill>(SKILL_CODE.INVALID, parsed.reason)
  }
  const rules: SkillRule[] = []
  try {
    await collectRules(join(folder, SKILL_RULES_DIRECTORY), SKILL_RULES_DIRECTORY, rules)
  } catch (error) {
    return buildFailureResult<Skill>(SKILL_CODE.READ_FAILED, messageOf(error))
  }
  return buildSuccessResult({
    name,
    description: parsed.description,
    source: 'builtin',
    editable: false,
    content: text,
    rules,
  })
}
