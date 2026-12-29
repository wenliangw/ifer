import { parse } from 'yaml'
import { SKILL_FRONTMATTER } from '../constants/index.ts'
import type { SkillParseResult } from '../types/index.ts'
import { isRecord, messageOf } from '../utils/index.ts'

/** Parses a skill entry document and validates its identity metadata. */
export function parseSkillDocument(text: string, expectedName: string): SkillParseResult {
  const match = SKILL_FRONTMATTER.exec(text)
  if (match === null) {
    return { ok: false, reason: 'skill has no frontmatter' }
  }
  let parsed: unknown
  try {
    parsed = parse(match[1] ?? '')
  } catch (error) {
    return { ok: false, reason: `frontmatter is not valid YAML: ${messageOf(error)}` }
  }
  if (!isRecord(parsed)) {
    return { ok: false, reason: 'frontmatter must be a mapping' }
  }
  const name = parsed['name']
  const description = parsed['description']
  if (typeof name !== 'string' || name.length === 0) {
    return { ok: false, reason: 'name must be a non-empty string' }
  }
  if (name !== expectedName) {
    return { ok: false, reason: `name must be ${expectedName}` }
  }
  if (typeof description !== 'string' || description.length === 0) {
    return { ok: false, reason: 'description must be a non-empty string' }
  }
  return { ok: true, description }
}
