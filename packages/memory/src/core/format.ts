import { parse, stringify } from 'yaml'
import {
  MEMORY_AUTHORS,
  MEMORY_ENFORCEMENTS,
  MEMORY_KINDS,
  MEMORY_SCOPES,
  MEMORY_STATUSES,
} from '../constants/index.ts'
import type {
  MemoryApplies,
  MemoryAuthor,
  MemoryKind,
  MemoryRecord,
  MemoryScope,
  MemorySource,
  MemoryStatus,
} from '../types/index.ts'
import { isRecord, messageOf, sha256 } from '../utils/index.ts'
import { isSafeSegment } from './paths.ts'

const KNOWN_KEYS = new Set([
  'id',
  'kind',
  'scope',
  'scenario',
  'project',
  'title',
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

const KNOWN_APPLIES_KEYS = new Set(['scenarios', 'nodes', 'tags', 'enforcement'])

const FRONTMATTER = new RegExp(
  '^---\\r?\\n([\\s\\S]*?)\\r?\\n---(?:\\r?\\n|$)([\\s\\S]*)$',
)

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
    if (!KNOWN_APPLIES_KEYS.has(key)) {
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
    if (!KNOWN_KEYS.has(key)) {
      extra[key] = value
    }
  }
  return Object.keys(extra).length > 0 ? extra : undefined
}

export type ParseResult =
  | { readonly ok: true; readonly record: MemoryRecord }
  | { readonly ok: false; readonly reason: string }

/** Validates frontmatter fields plus body and returns a full record. */
export function buildMemoryRecord(
  raw: unknown,
  body: string,
  path: string,
  fingerprint: string,
): MemoryRecord {
  if (!isRecord(raw)) {
    fail('frontmatter must be a mapping')
  }
  const id = asString(raw['id'], 'id')
  if (!isSafeSegment(id)) {
    fail('id must be a safe path segment')
  }
  const kind = asEnum(raw['kind'], MEMORY_KINDS, 'kind') as MemoryKind
  const scope = asEnum(raw['scope'], MEMORY_SCOPES, 'scope') as MemoryScope
  const scenario = asString(raw['scenario'], 'scenario')
  if (!isSafeSegment(scenario)) {
    fail('scenario must be a safe path segment')
  }
  const project = asOptionalString(raw['project'], 'project')
  if (scope === 'project') {
    if (project === undefined) {
      fail('project is required when scope is project')
    }
    if (!isSafeSegment(project)) {
      fail('project must be a safe path segment')
    }
  } else if (project !== undefined) {
    fail('project must be omitted when scope is scenario')
  }
  const title = asString(raw['title'], 'title')
  const when = asOptionalStringArray(raw['when'], 'when') ?? []
  const applies = asApplies(raw['applies'])
  const status = (raw['status'] === undefined
    ? 'active'
    : asEnum(raw['status'], MEMORY_STATUSES, 'status')) as MemoryStatus
  const archive = raw['archive'] === undefined ? false : asBoolean(raw['archive'], 'archive')
  const author = (raw['author'] === undefined
    ? 'user'
    : asEnum(raw['author'], MEMORY_AUTHORS, 'author')) as MemoryAuthor
  const created = asString(raw['created'], 'created')
  const updated = asString(raw['updated'], 'updated')
  const revision = raw['revision'] === undefined ? 1 : asInteger(raw['revision'], 'revision')
  const supersedes = asOptionalString(raw['supersedes'], 'supersedes')
  if (supersedes !== undefined && !isSafeSegment(supersedes)) {
    fail('supersedes must be a safe path segment')
  }
  const source =
    raw['source'] === undefined || raw['source'] === null ? undefined : asSource(raw['source'])
  const extra = collectExtra(raw)
  return {
    id,
    kind,
    scope,
    scenario,
    ...(project !== undefined ? { project } : {}),
    title,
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
    path,
    fingerprint,
    ...(extra !== undefined ? { extra } : {}),
  }
}

function serializeApplies(applies: MemoryApplies): Record<string, unknown> {
  const raw: Record<string, unknown> = {}
  if (applies.scenarios !== undefined) {
    raw['scenarios'] = [...applies.scenarios]
  }
  if (applies.nodes !== undefined) {
    raw['nodes'] = [...applies.nodes]
  }
  if (applies.tags !== undefined) {
    raw['tags'] = [...applies.tags]
  }
  if (applies.enforcement !== undefined) {
    raw['enforcement'] = applies.enforcement
  }
  return raw
}

/** Serializes a record to frontmatter plus body. Derived fields are not written. */
export function serializeMemoryRecord(record: MemoryRecord): string {
  const raw: Record<string, unknown> = {
    id: record.id,
    kind: record.kind,
    scope: record.scope,
    scenario: record.scenario,
    ...(record.project !== undefined ? { project: record.project } : {}),
    title: record.title,
    when: [...record.when],
    applies: serializeApplies(record.applies),
    status: record.status,
    archive: record.archive,
    author: record.author,
    created: record.created,
    updated: record.updated,
    revision: record.revision,
    ...(record.supersedes !== undefined ? { supersedes: record.supersedes } : {}),
    ...(record.source !== undefined ? { source: record.source } : {}),
  }
  for (const [key, value] of Object.entries(record.extra ?? {})) {
    if (!(key in raw)) {
      raw[key] = value
    }
  }
  const frontmatter = stringify(raw)
  const terminated = frontmatter.endsWith('\n') ? frontmatter : `${frontmatter}\n`
  return `---\n${terminated}---\n${record.body}`
}

/** Parses a complete memory file, computing its fingerprint. */
export function parseMemoryFile(text: string, path: string): ParseResult {
  const match = FRONTMATTER.exec(text)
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
    return {
      ok: true,
      record: buildMemoryRecord(parsed, body, path, sha256(text)),
    }
  } catch (error) {
    return { ok: false, reason: messageOf(error) }
  }
}
