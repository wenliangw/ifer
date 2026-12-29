/** Where a skill comes from. */
export type SkillSource = 'builtin' | 'user'

/** One rule document attached to a skill. */
export interface SkillRule {
  /** Rule path relative to the skill folder, using `/` separators. */
  readonly path: string
  /** Raw Markdown content of the rule document. */
  readonly content: string
}

/** List entry for one skill; enough to show it in a skill catalog. */
export interface SkillSummary {
  readonly name: string
  readonly description: string
  readonly source: SkillSource
  readonly editable: boolean
}

/** Full skill content, including its rule documents. */
export interface Skill extends SkillSummary {
  /** Raw content of the skill's `SKILL.md`. */
  readonly content: string
  /** Rule documents, sorted by their relative path. */
  readonly rules: readonly SkillRule[]
}

/** Result of parsing one skill entry document. */
export type SkillParseResult =
  | { readonly ok: true; readonly description: string }
  | { readonly ok: false; readonly reason: string }
