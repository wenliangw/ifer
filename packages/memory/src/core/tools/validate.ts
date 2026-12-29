import {
  MEMORY_ENFORCEMENTS,
  MEMORY_KINDS,
  MEMORY_STATUSES,
} from '../../constants/index.ts'
import type {
  MemoryApplies,
  MemoryEnforcement,
  MemoryKind,
  MemoryLsToolArguments,
  MemoryReadToolArguments,
  MemorySearchToolArguments,
  MemorySplitChild,
  MemorySplitToolArguments,
  MemoryStatus,
  MemoryUpdateInput,
  MemoryUpdateToolArguments,
  MemoryWriteInput,
  MemoryWriteToolArguments,
} from '../../types/index.ts'
import { isRecord } from '../../utils/index.ts'

function throwInputError(reason: string): never {
  throw new Error(reason)
}

function parseObject(text: string): Record<string, unknown> {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throwInputError('arguments must be valid JSON')
  }
  if (!isRecord(parsed)) {
    throwInputError('arguments must be a JSON object')
  }
  return parsed
}

function ensureOnlyKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
): void {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) {
      throwInputError(`${label}.${key} is not supported`)
    }
  }
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throwInputError(`${field} must be a non-empty string`)
  }
  return value
}

function asStringArray(value: unknown, field: string): string[] {
  if (
    !Array.isArray(value) ||
    value.some((item) => typeof item !== 'string' || item.trim().length === 0)
  ) {
    throwInputError(`${field} must be an array of non-empty strings`)
  }
  return [...value]
}

function asBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throwInputError(`${field} must be a boolean`)
  }
  return value
}

function asNonNegativeInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throwInputError(`${field} must be a non-negative integer`)
  }
  return value
}

function asApplies(value: unknown): MemoryApplies {
  if (!isRecord(value)) {
    throwInputError('applies must be an object')
  }
  ensureOnlyKeys(value, ['scenarios', 'nodes', 'tags', 'enforcement'], 'applies')
  const scenarios =
    value['scenarios'] === undefined
      ? undefined
      : asStringArray(value['scenarios'], 'applies.scenarios')
  const nodes =
    value['nodes'] === undefined ? undefined : asStringArray(value['nodes'], 'applies.nodes')
  const tags =
    value['tags'] === undefined ? undefined : asStringArray(value['tags'], 'applies.tags')
  let enforcement: MemoryEnforcement | undefined
  if (value['enforcement'] !== undefined) {
    if (
      typeof value['enforcement'] !== 'string' ||
      !(MEMORY_ENFORCEMENTS as readonly string[]).includes(value['enforcement'])
    ) {
      throwInputError('applies.enforcement must be one of must, should, info')
    }
    enforcement = value['enforcement'] as MemoryEnforcement
  }
  return {
    ...(scenarios !== undefined ? { scenarios } : {}),
    ...(nodes !== undefined ? { nodes } : {}),
    ...(tags !== undefined ? { tags } : {}),
    ...(enforcement !== undefined ? { enforcement } : {}),
  }
}

function asFields(value: unknown, label: string): MemoryUpdateInput {
  if (!isRecord(value)) {
    throwInputError(`${label} must be an object`)
  }
  ensureOnlyKeys(value, ['when', 'applies', 'body', 'supersedes'], label)
  const when =
    value['when'] === undefined ? undefined : asStringArray(value['when'], `${label}.when`)
  const applies =
    value['applies'] === undefined ? undefined : asApplies(value['applies'])
  const body =
    value['body'] === undefined ? undefined : asString(value['body'], `${label}.body`)
  const supersedes =
    value['supersedes'] === undefined
      ? undefined
      : asString(value['supersedes'], `${label}.supersedes`)
  return {
    ...(when !== undefined ? { when } : {}),
    ...(applies !== undefined ? { applies } : {}),
    ...(body !== undefined ? { body } : {}),
    ...(supersedes !== undefined ? { supersedes } : {}),
  }
}

function asWriteInput(value: unknown, label: string): MemoryWriteInput {
  const fields = asFields(value, label)
  if (fields.body === undefined) {
    throwInputError(`${label}.body is required`)
  }
  return { ...fields, body: fields.body }
}

function asChildren(value: unknown): readonly MemorySplitChild[] {
  if (!Array.isArray(value)) {
    throwInputError('children must be an array')
  }
  if (value.length < 2) {
    throwInputError('split requires at least two children')
  }
  const children: MemorySplitChild[] = []
  const slugs = new Set<string>()
  for (const item of value) {
    if (!isRecord(item)) {
      throwInputError('each child must be an object')
    }
    ensureOnlyKeys(item, ['slug', 'input'], 'child')
    const slug = asString(item['slug'], 'child.slug')
    if (slugs.has(slug)) {
      throwInputError(`duplicate child slug: ${slug}`)
    }
    slugs.add(slug)
    children.push({ slug, input: asWriteInput(item['input'], 'child.input') })
  }
  return children
}

function asKinds(value: unknown): readonly MemoryKind[] {
  const kinds = asStringArray(value, 'kinds')
  for (const kind of kinds) {
    if (!(MEMORY_KINDS as readonly string[]).includes(kind)) {
      throwInputError(`kinds contains invalid kind: ${kind}`)
    }
  }
  return kinds as readonly MemoryKind[]
}

function asStatuses(value: unknown): readonly MemoryStatus[] {
  const statuses = asStringArray(value, 'statuses')
  for (const status of statuses) {
    if (!(MEMORY_STATUSES as readonly string[]).includes(status)) {
      throwInputError(`statuses contains invalid status: ${status}`)
    }
  }
  return statuses as readonly MemoryStatus[]
}

/** Parses the arguments of `memory_ls`. */
export function parseLsArguments(text: string): MemoryLsToolArguments {
  const record = parseObject(text)
  ensureOnlyKeys(record, ['path'], 'arguments')
  return record['path'] === undefined ? {} : { path: asString(record['path'], 'path') }
}

/** Parses the arguments of `memory_read`. */
export function parseReadArguments(text: string): MemoryReadToolArguments {
  const record = parseObject(text)
  ensureOnlyKeys(record, ['path'], 'arguments')
  return { path: asString(record['path'], 'path') }
}

/** Parses the arguments of `memory_search`. */
export function parseSearchArguments(text: string): MemorySearchToolArguments {
  const record = parseObject(text)
  ensureOnlyKeys(record, ['query', 'kinds', 'statuses', 'caseSensitive', 'limit'], 'arguments')
  const kinds = record['kinds'] === undefined ? undefined : asKinds(record['kinds'])
  const statuses =
    record['statuses'] === undefined ? undefined : asStatuses(record['statuses'])
  const caseSensitive =
    record['caseSensitive'] === undefined
      ? undefined
      : asBoolean(record['caseSensitive'], 'caseSensitive')
  const limit =
    record['limit'] === undefined
      ? undefined
      : asNonNegativeInteger(record['limit'], 'limit')
  return {
    query: asString(record['query'], 'query'),
    ...(kinds !== undefined ? { kinds } : {}),
    ...(statuses !== undefined ? { statuses } : {}),
    ...(caseSensitive !== undefined ? { caseSensitive } : {}),
    ...(limit !== undefined ? { limit } : {}),
  }
}

/** Parses the arguments of `memory_write`. */
export function parseWriteArguments(text: string): MemoryWriteToolArguments {
  const record = parseObject(text)
  ensureOnlyKeys(record, ['path', 'input'], 'arguments')
  return {
    path: asString(record['path'], 'path'),
    input: asWriteInput(record['input'], 'input'),
  }
}

/** Parses the arguments of `memory_update`. */
export function parseUpdateArguments(text: string): MemoryUpdateToolArguments {
  const record = parseObject(text)
  ensureOnlyKeys(record, ['path', 'expectedFingerprint', 'patch'], 'arguments')
  return {
    path: asString(record['path'], 'path'),
    expectedFingerprint: asString(record['expectedFingerprint'], 'expectedFingerprint'),
    patch: asFields(record['patch'], 'patch'),
  }
}

/** Parses the arguments of `memory_split`. */
export function parseSplitArguments(text: string): MemorySplitToolArguments {
  const record = parseObject(text)
  ensureOnlyKeys(record, ['path', 'expectedFingerprint', 'children'], 'arguments')
  return {
    path: asString(record['path'], 'path'),
    expectedFingerprint: asString(record['expectedFingerprint'], 'expectedFingerprint'),
    children: asChildren(record['children']),
  }
}
