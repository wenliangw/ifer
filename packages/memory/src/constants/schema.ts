/** Matches YAML frontmatter and the body that follows it. */
export const MEMORY_FRONTMATTER = new RegExp(
  '^---\\r?\\n([\\s\\S]*?)\\r?\\n---(?:\\r?\\n|$)([\\s\\S]*)$',
)

/** Top-level frontmatter keys owned by the leaf schema. */
export const MEMORY_FRONTMATTER_KEYS: ReadonlySet<string> = new Set([
  'when',
  'applies',
  'status',
  'archive',
  'author',
  'created',
  'updated',
  'revision',
  'supersedes',
  'source',
])

/** Top-level frontmatter keys derived from the path and therefore forbidden. */
export const MEMORY_PATH_DERIVED_KEYS: ReadonlySet<string> = new Set([
  'id',
  'kind',
  'title',
  'scope',
  'scenario',
  'project',
])

/** Keys supported inside `applies`. */
export const MEMORY_APPLIES_KEYS: ReadonlySet<string> = new Set([
  'scenarios',
  'nodes',
  'tags',
  'enforcement',
])
