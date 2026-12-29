import type { LLMMessage } from '@ifer-ai/llm'
import { MEMORY_CODE, MEMORY_WRITE_TOOL_NAMES, createMemoryToolset } from '@ifer-ai/memory'
import type { MemoryLeaf, MemorySource, MemoryToolResult, MemoryToolset } from '@ifer-ai/memory'
import { DEFAULT_MEMORY_PIPELINE_MAX_STEPS, DEFAULT_MEMORY_SKILL_NAME, MEMORY_PIPELINE_CODE } from '../../constants/index.ts'
import type {
  MemoryPipelineInput,
  MemoryPipelineOptions,
  MemoryPipelineOutcome,
  MemoryPipelineResult,
} from '../../types/index.ts'
import { buildFailureResult, buildSuccessResult, messageOf } from '../../utils/index.ts'
import { completeModelStep } from '../model/index.ts'
import { buildCuratorMessages, findRuleContent } from '../prompt/index.ts'

function hasTraceableSource(source: MemorySource): boolean {
  return [source.thread, source.node, source.evidence].some(
    (value) => typeof value === 'string' && value.trim().length > 0,
  )
}

function isMutationTool(name: string): boolean {
  return MEMORY_WRITE_TOOL_NAMES.some((toolName) => toolName === name)
}

function actionForMutationTool(name: string): 'write' | 'update' | 'split' | undefined {
  if (name === 'memory_write') {
    return 'write'
  }
  if (name === 'memory_update') {
    return 'update'
  }
  if (name === 'memory_split') {
    return 'split'
  }
  return undefined
}

function leavesForMutation(name: string, data: unknown): readonly MemoryLeaf[] {
  if (name === 'memory_split') {
    return Array.isArray(data) ? (data as readonly MemoryLeaf[]) : []
  }
  return [data as MemoryLeaf]
}

function buildRejectedMutationResult(): MemoryToolResult {
  return {
    success: false,
    data: null,
    code: MEMORY_CODE.INVALID_INPUT,
    logType: 'error',
    reason: 'only one mutation is allowed per pipeline run',
  }
}

function buildOutcome(
  mutation: { readonly action: 'write' | 'update' | 'split'; readonly leaves: readonly MemoryLeaf[] } | undefined,
  finalText: string,
): MemoryPipelineResult<MemoryPipelineOutcome> {
  const reason = finalText.trim()
  if (mutation === undefined) {
    if (reason.length === 0) {
      return buildFailureResult(
        MEMORY_PIPELINE_CODE.LLM_FAILED,
        'model returned no final text',
      )
    }
    return buildSuccessResult({ action: 'skip', reason, leaves: [] })
  }
  return buildSuccessResult({
    action: mutation.action,
    reason: reason.length === 0 ? 'memory operation completed' : reason,
    leaves: mutation.leaves,
  })
}

/** Runs the tool-calling memory curator loop for one candidate. */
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
  let toolset: MemoryToolset
  try {
    toolset = createMemoryToolset({
      memory: options.memory,
      scenario: input.scenario,
      source: input.source,
      allowWrite: true,
    })
  } catch (error) {
    return buildFailureResult(MEMORY_PIPELINE_CODE.INVALID_INPUT, messageOf(error))
  }
  const tools = toolset.definitions()
  const messages: LLMMessage[] = [
    ...buildCuratorMessages(skill, writing, evolution, examples, input),
  ]
  let mutation:
    | { readonly action: 'write' | 'update' | 'split'; readonly leaves: readonly MemoryLeaf[] }
    | undefined
  for (let step = 0; step < DEFAULT_MEMORY_PIPELINE_MAX_STEPS; step += 1) {
    const modelStep = await completeModelStep(options.llm, messages, tools)
    if (!modelStep.ok) {
      return buildFailureResult(MEMORY_PIPELINE_CODE.LLM_FAILED, modelStep.reason)
    }
    if (modelStep.toolCalls.length === 0) {
      return buildOutcome(mutation, modelStep.text)
    }
    messages.push({
      role: 'assistant',
      ...(modelStep.text.length > 0 ? { content: modelStep.text } : {}),
      toolCalls: modelStep.toolCalls,
    })
    for (const call of modelStep.toolCalls) {
      if (mutation !== undefined && isMutationTool(call.name)) {
        messages.push({
          role: 'tool',
          toolCallId: call.id,
          content: JSON.stringify(buildRejectedMutationResult()),
        })
        continue
      }
      let toolResult: MemoryToolResult
      try {
        toolResult = await toolset.execute(call.name, call.arguments)
      } catch (error) {
        return buildFailureResult(MEMORY_PIPELINE_CODE.MEMORY_FAILED, messageOf(error))
      }
      if (toolResult.success && isMutationTool(call.name)) {
        const action = actionForMutationTool(call.name)
        if (action !== undefined) {
          mutation = {
            action,
            leaves: leavesForMutation(call.name, toolResult.data),
          }
        }
      }
      messages.push({
        role: 'tool',
        toolCallId: call.id,
        content: JSON.stringify(toolResult),
      })
    }
  }
  if (mutation !== undefined) {
    return buildOutcome(mutation, '')
  }
  return buildFailureResult(
    MEMORY_PIPELINE_CODE.LLM_FAILED,
    `memory curator exceeded ${DEFAULT_MEMORY_PIPELINE_MAX_STEPS} model steps`,
  )
}
