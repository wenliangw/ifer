import { describe, expect, test } from 'vitest'
import { SKILL_CODE, createSkills } from '../src/index.ts'
import type { Skill, SkillSummary } from '../src/index.ts'

describe('skills', () => {
  test('lists the built-in skill as read-only', async () => {
    const skills = createSkills()
    const result = await skills.list()
    if (!result.success) {
      throw new Error(`expected success, got ${result.code}`)
    }
    const summaries: readonly SkillSummary[] = result.data
    expect(summaries).toHaveLength(1)
    expect(summaries[0]).toMatchObject({
      name: 'memory-curator',
      source: 'builtin',
      editable: false,
    })
    expect(summaries[0]?.description.length).toBeGreaterThan(0)
  })

  test('reads a skill with its rule documents', async () => {
    const skills = createSkills()
    const result = await skills.read('memory-curator')
    if (!result.success) {
      throw new Error(`expected success, got ${result.code}`)
    }
    const skill: Skill = result.data
    expect(skill.name).toBe('memory-curator')
    expect(skill.source).toBe('builtin')
    expect(skill.editable).toBe(false)
    expect(skill.content).toContain('# Memory Curator')
    expect(skill.rules.map((rule) => rule.path)).toEqual([
      'rules/evolution.md',
      'rules/examples.md',
      'rules/writing.md',
    ])
    expect(skill.rules[0]?.content).toContain('# Evolution rules')
    expect(skill.rules[1]?.content).toContain('# Examples and anti-patterns')
    expect(skill.rules[2]?.content).toContain('# Writing rules')
  })

  test('returns SKILL_NOT_FOUND for an unknown skill', async () => {
    const skills = createSkills()
    const result = await skills.read('missing-skill')
    expect(result).toMatchObject({ success: false, code: SKILL_CODE.NOT_FOUND })
  })
})
