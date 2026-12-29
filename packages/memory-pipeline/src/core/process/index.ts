import type { MemorySource } from '@ifer-ai/memory'
import { DEFAULT_MEMORY_SKILL_NAME, MEMORY_PIPELINE_CODE } from '../../constants/index.ts'
import type {
  MemoryPipelineInput,
  MemoryPipelineOptions,
  MemoryPipelineOutcome,
  MemoryPipelineResult,
} from '../../types/index.ts'
import { buildFailureResult } from '../../utils/index.ts'
import { applyPlan } from '../apply/index.ts'
import { loadLocalTree } from '../context/index.ts'
import { completeModel } from '../model/index.ts'
import { buildDraftMessages, buildPlanMessages, findRuleContent } from '../prompt/index.ts'
import { parseDraft, parsePlan } from '../validate/index.ts'

function hasTraceableSource(source: MemorySource): boolean {
  return [source.thread, source.node, source.evidence].some(
    (value) => typeof value === 'string' && value.trim().length > 0,
  )
}

/** Runs the two-stage memory curation pipeline for one candidate. */
export async function processCandidate(
  options: MemoryPipelineOptions,
  input: MemoryPipelineInput,
): Promise<MemoryPipelineResult<MemoryPipelineOutcome>> {
  if (typeof input.scenario !== 'string' || input.scenario.trim().length === 0) {
    return buildFailureResult(MEMORY_PIPELINE_CODE.INVALID_INPUT, 'scenario must be a non-empty string')
  }
  if (typeof input.candidate !== 'string' || input.candidate.trim().length === 0) {
    return buildFailureResult(MEMORY_PIPELINE_CODE.INVALID_INPUT, 'candidate must be a non-empty string')
  }
  if (!hasTraceableSource(input.source)) {
    return buildFailureResult(MEMORY_PIPELINE_CODE.INVALID_INPUT, 'source must provide a traceable anchor')
  }
  const skillName = options.skillName ?? DEFAULT_MEMORY_SKILL_NAME
  const skillResult = await options.skills.read(skillName)
  if (!skillResult.success) {
    return buildFailureResult(
      MEMORY_PIPELINE_CODE.SKILL_FAILED,
      `${skillResult.code}: ${skillResult.reason ?? 'skill was not found'}`,
    )
  }
  const skill = skillResult.data
  const writing = findRuleContent(skill, 'writing')
  const evolution = findRuleContent(skill, 'evolution')
  const examples = findRuleContent(skill, 'examples')
  if (writing === undefined || evolution === undefined || examples === undefined) {
    return buildFailureResult(
      MEMORY_PIPELINE_CODE.SKILL_FAILED,
      `${skillName} is missing required rule documents`,
    )
  }
  const draftText = await completeModel(
    options.llm,
    buildDraftMessages(skill, writing, input),
  )
  if (!draftText.ok) {
    return buildFailureResult(MEMORY_PIPELINE_CODE.LLM_FAILED, draftText.reason)
  }
  const draftResult = parseDraft(draftText.text)
  if (!draftResult.success) {
    return buildFailureResult(draftResult.code, draftResult.reason)
  }
  const contextResult = await loadLocalTree(options.memory, input.scenario, draftResult.data)
  if (!contextResult.success) {
    return buildFailureResult(contextResult.code, contextResult.reason)
  }
  const planText = await completeModel(
    options.llm,
    buildPlanMessages(
      skill,
      writing,
      evolution,
      examples,
      draftResult.data,
      contextResult.data,
      input,
    ),
  )
  if (!planText.ok) {
    return buildFailureResult(MEMORY_PIPELINE_CODE.LLM_FAILED, planText.reason)
  }
  const planResult = parsePlan(planText.text)
  if (!planResult.success) {
    return buildFailureResult(planResult.code, planResult.reason)
  }
  return applyPlan(options.memory, input, contextResult.data, planResult.data)
}
