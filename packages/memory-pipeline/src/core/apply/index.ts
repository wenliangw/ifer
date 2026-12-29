import type { Memory, MemoryLeaf } from '@ifer-ai/memory'
import { MEMORY_PIPELINE_CODE } from '../../constants/index.ts'
import type {
  MemoryLocalTree,
  MemoryPipelineInput,
  MemoryPipelineOutcome,
  MemoryPipelineResult,
  MemoryPlan,
} from '../../types/index.ts'
import { buildFailureResult, buildSuccessResult } from '../../utils/index.ts'

function buildInvalidPlanResult(reason: string): MemoryPipelineResult<MemoryPipelineOutcome> {
  return buildFailureResult(MEMORY_PIPELINE_CODE.INVALID_PLAN, reason)
}

function buildMemoryFailureResult(code: string, reason: string | undefined): MemoryPipelineResult<MemoryPipelineOutcome> {
  return buildFailureResult(
    MEMORY_PIPELINE_CODE.MEMORY_FAILED,
    reason === undefined ? code : `${code}: ${reason}`,
  )
}

/** Validates a plan against the local tree and applies it through the memory store. */
export async function applyPlan(
  memory: Memory,
  input: MemoryPipelineInput,
  context: MemoryLocalTree,
  plan: MemoryPlan,
): Promise<MemoryPipelineResult<MemoryPipelineOutcome>> {
  if (plan.action === 'skip') {
    return buildSuccessResult({ action: 'skip', reason: plan.reason, leaves: [] })
  }
  const localLeaves = new Map<string, MemoryLeaf>()
  if (context.leaf !== undefined) {
    localLeaves.set(context.leaf.path, context.leaf)
  }
  for (const child of context.children) {
    localLeaves.set(child.path, child)
  }
  if (plan.action === 'write') {
    if (context.leaf !== undefined || localLeaves.has(plan.path)) {
      return buildInvalidPlanResult('write target already exists; use update or split')
    }
    const underFolder = plan.path.startsWith(`${context.targetFolder}/`)
    if (context.children.length > 0) {
      if (!underFolder) {
        return buildInvalidPlanResult('target folder exists; write must target a new child leaf')
      }
    } else if (plan.path !== context.targetPath && !underFolder) {
      return buildInvalidPlanResult('write path must be the target leaf or under the target folder')
    }
    const result = await memory.write(plan.path, { ...plan.input, source: input.source })
    if (!result.success) {
      return buildMemoryFailureResult(result.code, result.reason)
    }
    return buildSuccessResult({ action: 'write', reason: plan.reason, leaves: [result.data] })
  }
  const target = localLeaves.get(plan.path)
  if (target === undefined) {
    return buildInvalidPlanResult('update/split path is not a leaf in the local tree')
  }
  if (target.fingerprint !== plan.expectedFingerprint) {
    return buildInvalidPlanResult('expectedFingerprint does not match the local leaf')
  }
  if (plan.action === 'update') {
    const result = await memory.update(plan.path, plan.patch, {
      expectedFingerprint: plan.expectedFingerprint,
    })
    if (!result.success) {
      return buildMemoryFailureResult(result.code, result.reason)
    }
    return buildSuccessResult({ action: 'update', reason: plan.reason, leaves: [result.data] })
  }
  const result = await memory.split(plan.path, plan.children, {
    expectedFingerprint: plan.expectedFingerprint,
  })
  if (!result.success) {
    return buildMemoryFailureResult(result.code, result.reason)
  }
  return buildSuccessResult({ action: 'split', reason: plan.reason, leaves: result.data })
}
