import { MEMORY_CODE, MEMORY_ENFORCEMENTS } from '../../constants/index.ts'
import type { MemoryLeaf, MemoryResult, MemoryRouteInput } from '../../types/index.ts'
import { buildFailureResult, buildSuccessResult } from '../../utils/index.ts'
import { listMemory } from '../list/index.ts'
import { resolveMemoryScopePrefix } from '../scope.ts'

function isRoutableLeaf(leaf: MemoryLeaf): boolean {
  return (
    (leaf.applies.scenarios?.length ?? 0) > 0 ||
    (leaf.applies.nodes?.length ?? 0) > 0 ||
    (leaf.applies.tags?.length ?? 0) > 0
  )
}

function matchesScenario(leaf: MemoryLeaf, scenario: string): boolean {
  if (leaf.scenario !== scenario) {
    return false
  }
  const scenarios = leaf.applies.scenarios
  if (scenarios === undefined || scenarios.length === 0) {
    return true
  }
  return scenarios.includes(scenario)
}

function matchesNode(leaf: MemoryLeaf, nodeKind: string, tags: ReadonlySet<string>): boolean {
  const enforcement = leaf.applies.enforcement ?? 'info'
  if (enforcement === 'must') {
    return true
  }
  if ((leaf.applies.nodes ?? []).includes(nodeKind)) {
    return true
  }
  return (leaf.applies.tags ?? []).some((tag) => tags.has(tag))
}

/** Deterministic scope-aware route: active leaves matching scenario, node kind and tags. */
export async function routeMemory(
  root: string,
  input: MemoryRouteInput,
): Promise<MemoryResult<readonly MemoryLeaf[]>> {
  if (typeof input.scenario !== 'string' || input.scenario.length === 0) {
    return buildFailureResult<readonly MemoryLeaf[]>(
      MEMORY_CODE.INVALID_INPUT,
      'scenario must be a non-empty string',
    )
  }
  if (typeof input.node.kind !== 'string' || input.node.kind.length === 0) {
    return buildFailureResult<readonly MemoryLeaf[]>(
      MEMORY_CODE.INVALID_INPUT,
      'node.kind must be a non-empty string',
    )
  }
  if (input.node.tags !== undefined && !Array.isArray(input.node.tags)) {
    return buildFailureResult<readonly MemoryLeaf[]>(
      MEMORY_CODE.INVALID_INPUT,
      'node.tags must be an array of strings',
    )
  }
  const prefix = resolveMemoryScopePrefix(input.scenario, input.prefix)
  if (prefix === undefined) {
    return buildFailureResult<readonly MemoryLeaf[]>(
      MEMORY_CODE.INVALID_INPUT,
      'invalid scenario or prefix',
    )
  }
  const listed = await listMemory(root, prefix)
  if (!listed.success) {
    return buildFailureResult<readonly MemoryLeaf[]>(listed.code, listed.reason)
  }
  const tags = new Set(input.node.tags ?? [])
  const leaves = listed.data
    .filter(
      (leaf) =>
        leaf.status === 'active' &&
        !leaf.archive &&
        isRoutableLeaf(leaf) &&
        matchesScenario(leaf, input.scenario) &&
        matchesNode(leaf, input.node.kind, tags),
    )
    .sort((left, right) => {
      const leftPriority = MEMORY_ENFORCEMENTS.indexOf(left.applies.enforcement ?? 'info')
      const rightPriority = MEMORY_ENFORCEMENTS.indexOf(right.applies.enforcement ?? 'info')
      if (leftPriority !== rightPriority) {
        return leftPriority - rightPriority
      }
      if (left.updated !== right.updated) {
        return left.updated < right.updated ? 1 : -1
      }
      return left.path.localeCompare(right.path)
    })
  return buildSuccessResult(leaves)
}
