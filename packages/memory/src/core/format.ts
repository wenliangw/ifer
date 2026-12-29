import { parse, stringify } from 'yaml'
import {
  MEMORY_APPLIES_KEYS,
  MEMORY_AUTHORS,
  MEMORY_ENFORCEMENTS,
  MEMORY_FRONTMATTER,
  MEMORY_FRONTMATTER_KEYS,
  MEMORY_PATH_DERIVED_KEYS,
  MEMORY_STATUSES,
} from '../constants/index.ts'
import type {
  MemoryApplies,
  MemoryAuthor,
  MemoryLeaf,
  MemoryParseResult,
  MemoryPathInfo,
  MemorySource,
  MemoryStatus,
} from '../types/index.ts'
import { isRecord, messageOf, sha256 } from '../utils/index.ts'

function fail(message: string): never {
  throw new Error(message)
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    fail(`${field} must be a non-empty string`)
  }
  return value
}

function asOptionalString(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) {
    return undefined
  }
  return asString(value, field)
}

function asEnum<T extends string>(value: unknown, values: readonly T[], field: string): T {
  if (typeof value !== 'string' || !values.includes(value as T)) {
    fail(`${field} must be one of ${values.join(', ')}`)
  }
  return value as T
}

function asBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    fail(`${field} must be a boolean`)
  }
  return value
}

function asInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    fail(`${field} must be an integer >= 1`)
  }
  return value
}

function asOptionalStringArray(value: unknown, field: string): string[] | undefined {
  if (value === undefined || value === null) {
    return undefined
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    fail(`${field} must be an array of strings`)
  }
  return [...value]
}

function asApplies(value: unknown): MemoryApplies {
  if (value === undefined || value === null) {
    return {}
  }
  if (!isRecord(value)) {
    fail('applies must be a mapping')
  }
  for (const key of Object.keys(value)) {
    if (!MEMORY_APPLIES_KEYS.has(key)) {
      fail(`applies.${key} is not supported`)
    }
  }
  const scenarios = asOptionalStringArray(value['scenarios'], 'applies.scenarios')
  const nodes = asOptionalStringArray(value['nodes'], 'applies.nodes')
  const tags = asOptionalStringArray(value['tags'], 'applies.tags')
  const enforcement =
    value['enforcement'] === undefined || value['enforcement'] === null
      ? undefined
      : asEnum(value['enforcement'], MEMORY_ENFORCEMENTS, 'applies.enforcement')
  return {
    ...(scenarios !== undefined ? { scenarios } : {}),
    ...(nodes !== undefined ? { nodes } : {}),
    ...(tags !== undefined ? { tags } : {}),
    ...(enforcement !== undefined ? { enforcement } : {}),
  }
}

function asSource(value: unknown): MemorySource {
  if (!isRecord(value)) {
    fail('source must be a mapping')
  }
  const thread = asOptionalString(value['thread'], 'source.thread')
  const node = asOptionalString(value['node'], 'source.node')
  const evidence = asOptionalString(value['evidence'], 'source.evidence')
  return {
    ...(thread !== undefined ? { thread } : {}),
    ...(node !== undefined ? { node } : {}),
    ...(evidence !== undefined ? { evidence } : {}),
  }
}

function collectExtra(raw: Record<string, unknown>): Record<string, unknown> | undefined {
  const extra: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (!MEMORY_FRONTMATTER_KEYS.has(key) && !MEMORY_PATH_DERIVED_KEYS.has(key)) {
      extra[key] = value
    }
  }
  return Object.keys(extra).length > 0 ? extra : undefined
}

function buildMemoryLeaf(
  pathInfo: MemoryPathInfo,
  raw: unknown,
  body: string,
  fingerprint: string,
): MemoryLeaf {
  if (!isRecord(raw)) {
    fail('frontmatter must be a mapping')
  }
  for (const key of MEMORY_PATH_DERIVED_KEYS) {
    if (key in raw) {
      fail(`${key} is derived from the path and must not be in frontmatter`)
    }
  }
  const when = asOptionalStringArray(raw['when'], 'when') ?? []
  const applies = asApplies(raw['applies'])
  const status: MemoryStatus =
    raw['status'] === undefined ? 'active' : asEnum(raw['status'], MEMORY_STATUSES, 'status')
  const archive = raw['archive'] === undefined ? false : asBoolean(raw['archive'], 'archive')
  const author: MemoryAuthor =
    raw['author'] === undefined ? 'user' : asEnum(raw['author'], MEMORY_AUTHORS, 'author')
  const created = asString(raw['created'], 'created')
  const updated = asString(raw['updated'], 'updated')
  const revision = raw['revision'] === undefined ? 1 : asInteger(raw['revision'], 'revision')
  const supersedes = asOptionalString(raw['supersedes'], 'supersedes')
  const source =
    raw['source'] === undefined || raw['source'] === null ? undefined : asSource(raw['source'])
  const extra = collectExtra(raw)
  return {
    path: pathInfo.path,
    scenario: pathInfo.scenario,
    kind: pathInfo.kind,
    when,
    applies,
    status,
    archive,
    author,
    created,
    updated,
    revision,
    ...(supersedes !== undefined ? { supersedes } : {}),
    ...(source !== undefined ? { source } : {}),
    body,
    fingerprint,
    ...(extra !== undefined ? { extra } : {}),
  }
}

/** Parses one leaf file against its already-validated tree path. */
export function parseMemoryFile(text: string, pathInfo: MemoryPathInfo): MemoryParseResult {
  const match = MEMORY_FRONTMATTER.exec(text)
  if (match === null) {
    return { ok: false, reason: 'file has no frontmatter' }
  }
  const frontmatter = match[1] ?? ''
  const body = match[2] ?? ''
  let parsed: unknown
  try {
    parsed = parse(frontmatter)
  } catch (error) {
    return { ok: false, reason: `frontmatter is not valid YAML: ${messageOf(error)}` }
  }
  try {
    return { ok: true, leaf: buildMemoryLeaf(pathInfo, parsed, body, sha256(text)) }
  } catch (error) {
    return { ok: false, reason: messageOf(error) }
  }
}

/** Serializes a leaf as YAML frontmatter plus its Markdown body. */
export function serializeMemoryFile(leaf: MemoryLeaf): string {
  const frontmatter: Record<string, unknown> = {
    when: leaf.when,
    applies: leaf.applies,
    status: leaf.status,
    archive: leaf.archive,
    author: leaf.author,
    created: leaf.created,
    updated: leaf.updated,
    revision: leaf.revision,
    ...(leaf.supersedes !== undefined ? { supersedes: leaf.supersedes } : {}),
    ...(leaf.source !== undefined ? { source: leaf.source } : {}),
    ...(leaf.extra ?? {}),
  }
  const yaml = stringify(frontmatter).trimEnd()
  return `---\n${yaml}\n---\n${leaf.body}`
}
