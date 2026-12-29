import { MEMORY_CODE } from '../constants/index.ts'
import type {
  MemoryEnforcement,
  MemoryRecord,
  MemoryResult,
  MemoryRouteInput,
} from '../types/index.ts'
import { failureResult, messageOf, successResult } from '../utils/index.ts'
import { isSafeSegment } from './paths.ts'
import { scanMemory } from './store.ts'

const PRIORITY: Record<MemoryEnforcement, number> = {
  must: 0,
  should: 1,
  info: 2,
}

function routable(record: MemoryRecord): boolean {
  const scenarios = record.applies.scenarios?.length ?? 0
  const nodes = record.applies.nodes?.length ?? 0
  const tags = record.applies.tags?.length ?? 0
  return scenarios > 0 || nodes > 0 || tags > 0
}

function matchesNode(record: MemoryRecord, nodeKind: string, tags: ReadonlySet<string>): boolean {
  const enforcement = record.applies.enforcement ?? 'info'
  if (enforcement === 'must') {
    return true
  }
  if ((record.applies.nodes ?? []).includes(nodeKind)) {
    return true
  }
  return (record.applies.tags ?? []).some((tag) => tags.has(tag))
}

function matchesScenario(record: MemoryRecord, scenario: string): boolean {
  const scenarios = record.applies.scenarios
  if (scenarios === undefined || scenarios.length === 0) {
    return true
  }
  return scenarios.includes(scenario)
}

/** Deterministic node-stage route: active records matching scenario, node kind and tags. */
export async function routeMemory(
  root: string,
  input: MemoryRouteInput,
): Promise<MemoryResult<readonly MemoryRecord[]>> {
  if (typeof input?.scenario !== 'string' || !isSafeSegment(input.scenario)) {
    return failureResult<readonly MemoryRecord[]>(
      MEMORY_CODE.INVALID_INPUT,
      'scenario must be a safe path segment',
    )
  }
  if (typeof input.node?.kind !== 'string' || input.node.kind.length === 0) {
    return failureResult<readonly MemoryRecord[]>(
      MEMORY_CODE.INVALID_INPUT,
      'node.kind must be a non-empty string',
    )
  }
  const tags = new Set(input.node.tags ?? [])
  try {
    const scan = await scanMemory(root)
    const nodes = scan.records
      .filter(
        (record) =>
          record.status === 'active' &&
          !record.archive &&
          routable(record) &&
          matchesScenario(record, input.scenario) &&
          matchesNode(record, input.node.kind, tags),
      )
      .sort((left, right) => {
        const leftPriority = PRIORITY[left.applies.enforcement ?? 'info']
        const rightPriority = PRIORITY[right.applies.enforcement ?? 'info']
        if (leftPriority !== rightPriority) {
          return leftPriority - rightPriority
        }
        if (left.updated !== right.updated) {
          return left.updated < right.updated ? 1 : -1
        }
        return left.id.localeCompare(right.id)
      })
    return successResult(nodes)
  } catch (error) {
    return failureResult<readonly MemoryRecord[]>(MEMORY_CODE.READ_FAILED, messageOf(error))
  }
}
