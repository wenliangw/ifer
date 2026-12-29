import { MEMORY_ENFORCEMENTS, MEMORY_KINDS } from '@ifer-ai/memory'
import type {
  MemoryApplies,
  MemoryEnforcement,
  MemoryKind,
  MemorySplitChild,
  MemoryUpdateInput,
  MemoryWriteInput,
} from '@ifer-ai/memory'
import { MEMORY_PIPELINE_CODE } from '../../constants/index.ts'
import type {
  MemoryDraft,
  MemoryPipelineResult,
  MemoryPlan,
} from '../../types/index.ts'
import { buildFailureResult, isRecord, messageOf, buildSuccessResult } from '../../utils/index.ts'
import { parseJsonObject } from '../format.ts'

function fail(reason: string): never {
  throw new Error(reason)
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    fail(`${field} must be a non-empty string`)
  }
  return value
}

function asStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || item.trim().length === 0)) {
    fail(`${field} must be an array of non-empty strings`)
  }
  return [...value]
}

function asApplies(value: unknown): MemoryApplies {
  if (!isRecord(value)) {
    fail('applies must be an object')
  }
  for (const key of Object.keys(value)) {
    if (!['scenarios', 'nodes', 'tags', 'enforcement'].includes(key)) {
      fail(`applies.${key} is not supported`)
    }
  }
  const scenarios = value['scenarios'] === undefined ? undefined : asStringArray(value['scenarios'], 'applies.scenarios')
  const nodes = value['nodes'] === undefined ? undefined : asStringArray(value['nodes'], 'applies.nodes')
  const tags = value['tags'] === undefined ? undefined : asStringArray(value['tags'], 'applies.tags')
  let enforcement: MemoryEnforcement | undefined
  if (value['enforcement'] !== undefined) {
    if (
      typeof value['enforcement'] !== 'string' ||
      !(MEMORY_ENFORCEMENTS as readonly string[]).includes(value['enforcement'])
    ) {
      fail('applies.enforcement must be one of must, should, info')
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

function asFields(value: unknown): MemoryUpdateInput {
  if (!isRecord(value)) {
    fail('fields must be an object')
  }
  for (const key of Object.keys(value)) {
    if (!['when', 'applies', 'body', 'supersedes'].includes(key)) {
      fail(`field ${key} is not supported`)
    }
  }
  const when = value['when'] === undefined ? undefined : asStringArray(value['when'], 'when')
  const applies = value['applies'] === undefined ? undefined : asApplies(value['applies'])
  const body = value['body'] === undefined ? undefined : asString(value['body'], 'body')
  const supersedes = value['supersedes'] === undefined ? undefined : asString(value['supersedes'], 'supersedes')
  return {
    ...(when !== undefined ? { when } : {}),
    ...(applies !== undefined ? { applies } : {}),
    ...(body !== undefined ? { body } : {}),
    ...(supersedes !== undefined ? { supersedes } : {}),
  }
}

function asWriteInput(value: unknown): MemoryWriteInput {
  const fields = asFields(value)
  if (fields.body === undefined) {
    fail('body is required')
  }
  return { ...fields, body: fields.body }
}

/** Parses the first model response into a draft. */
export function parseDraft(text: string): MemoryPipelineResult<MemoryDraft> {
  try {
    const raw = parseJsonObject(text)
    const kindValue = asString(raw['kind'], 'kind')
    if (!(MEMORY_KINDS as readonly string[]).includes(kindValue)) {
      fail(`kind must be one of ${MEMORY_KINDS.join(', ')}`)
    }
    const kind = kindValue as MemoryKind
    const area = raw['area'] === undefined ? [] : asStringArray(raw['area'], 'area')
    const leaf = asString(raw['leaf'], 'leaf')
    const when = raw['when'] === undefined ? [] : asStringArray(raw['when'], 'when')
    const applies = raw['applies'] === undefined ? {} : asApplies(raw['applies'])
    const body = asString(raw['body'], 'body')
    return buildSuccessResult({ kind, area, leaf, when, applies, body })
  } catch (error) {
    return buildFailureResult(MEMORY_PIPELINE_CODE.INVALID_DRAFT, messageOf(error))
  }
}

/** Parses the second model response into an operation plan. */
export function parsePlan(text: string): MemoryPipelineResult<MemoryPlan> {
  try {
    const raw = parseJsonObject(text)
    const action = asString(raw['action'], 'action')
    const reason = typeof raw['reason'] === 'string' ? raw['reason'] : ''
    if (action === 'skip') {
      return buildSuccessResult({ action: 'skip', reason })
    }
    const path = asString(raw['path'], 'path')
    if (action === 'write') {
      return buildSuccessResult({ action: 'write', reason, path, input: asWriteInput(raw['input']) })
    }
    if (action === 'update') {
      const expectedFingerprint = asString(raw['expectedFingerprint'], 'expectedFingerprint')
      return buildSuccessResult({
        action: 'update',
        reason,
        path,
        patch: asFields(raw['patch']),
        expectedFingerprint,
      })
    }
    if (action === 'split') {
      const expectedFingerprint = asString(raw['expectedFingerprint'], 'expectedFingerprint')
      if (!Array.isArray(raw['children'])) {
        fail('children must be an array')
      }
      const children: MemorySplitChild[] = []
      for (const child of raw['children']) {
        if (!isRecord(child)) {
          fail('each child must be an object')
        }
        const slug = asString(child['slug'], 'child.slug')
        children.push({ slug, input: asWriteInput(child['input']) })
      }
      if (children.length < 2) {
        fail('split requires at least two children')
      }
      return buildSuccessResult({ action: 'split', reason, path, children, expectedFingerprint })
    }
    fail(`unknown action: ${action}`)
  } catch (error) {
    return buildFailureResult(MEMORY_PIPELINE_CODE.INVALID_PLAN, messageOf(error))
  }
}
