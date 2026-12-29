/** Matches YAML frontmatter and the body that follows it. */
export const SKILL_FRONTMATTER = new RegExp(
  '^---\\r?\\n([\\s\\S]*?)\\r?\\n---(?:\\r?\\n|$)([\\s\\S]*)$',
)
