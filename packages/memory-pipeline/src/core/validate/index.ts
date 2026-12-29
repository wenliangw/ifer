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

function throwValidationError(reason: string): never {
  throw new Error(reason)
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throwValidationError(`${field} must be a non-empty string`)
  }
  return value
}

function asStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || item.trim().length === 0)) {
    throwValidationError(`${field} must be an array of non-empty strings`)
  }
  return [...value]
}

function asApplies(value: unknown): MemoryApplies {
  if (!isRecord(value)) {
    throwValidationError('applies must be an object')
  }
  for (const key of Object.keys(value)) {
    if (!['scenarios', 'nodes', 'tags', 'enforcement'].includes(key)) {
      throwValidationError(`applies.${key} is not supported`)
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
      throwValidationError('applies.enforcement must be one of must, should, info')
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
    throwValidationError('fields must be an object')
  }
  for (const key of Object.keys(value)) {
    if (!['when', 'applies', 'body', 'supersedes'].includes(key)) {
      throwValidationError(`field ${key} is not supported`)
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
    throwValidationError('body is required')
  }
  return { ...fields, body: fields.body }
}

/** Parses the first model response into a draft. */
export function parseDraft(text: string): MemoryPipelineResult<MemoryDraft> {
  try {
    const parsed = parseJsonObject(text)
    const kindValue = asString(parsed['kind'], 'kind')
    if (!(MEMORY_KINDS as readonly string[]).includes(kindValue)) {
      throwValidationError(`kind must be one of ${MEMORY_KINDS.join(', ')}`)
    }
    const kind = kindValue as MemoryKind
    const area = parsed['area'] === undefined ? [] : asStringArray(parsed['area'], 'area')
    const leaf = asString(parsed['leaf'], 'leaf')
    const when = parsed['when'] === undefined ? [] : asStringArray(parsed['when'], 'when')
    const applies = parsed['applies'] === undefined ? {} : asApplies(parsed['applies'])
    const body = asString(parsed['body'], 'body')
    return buildSuccessResult({ kind, area, leaf, when, applies, body })
  } catch (error) {
    return buildFailureResult(MEMORY_PIPELINE_CODE.INVALID_DRAFT, messageOf(error))
  }
}

/** Parses the second model response into an operation plan. */
export function parsePlan(text: string): MemoryPipelineResult<MemoryPlan> {
  try {
    const parsed = parseJsonObject(text)
    const action = asString(parsed['action'], 'action')
    const reason = typeof parsed['reason'] === 'string' ? parsed['reason'] : ''
    if (action === 'skip') {
      return buildSuccessResult({ action: 'skip', reason })
    }
    const path = asString(parsed['path'], 'path')
    if (action === 'write') {
      return buildSuccessResult({ action: 'write', reason, path, input: asWriteInput(parsed['input']) })
    }
    if (action === 'update') {
      const expectedFingerprint = asString(parsed['expectedFingerprint'], 'expectedFingerprint')
      return buildSuccessResult({
        action: 'update',
        reason,
        path,
        patch: asFields(parsed['patch']),
        expectedFingerprint,
      })
    }
    if (action === 'split') {
      const expectedFingerprint = asString(parsed['expectedFingerprint'], 'expectedFingerprint')
      if (!Array.isArray(parsed['children'])) {
        throwValidationError('children must be an array')
      }
      const children: MemorySplitChild[] = []
      for (const child of parsed['children']) {
        if (!isRecord(child)) {
          throwValidationError('each child must be an object')
        }
        const slug = asString(child['slug'], 'child.slug')
        children.push({ slug, input: asWriteInput(child['input']) })
      }
      if (children.length < 2) {
        throwValidationError('split requires at least two children')
      }
      return buildSuccessResult({ action: 'split', reason, path, children, expectedFingerprint })
    }
    throwValidationError(`unknown action: ${action}`)
  } catch (error) {
    return buildFailureResult(MEMORY_PIPELINE_CODE.INVALID_PLAN, messageOf(error))
  }
}
