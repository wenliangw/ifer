import type { LLMMessage } from '@ifer-ai/llm'
import { RUNTIME_CODE } from '../../constants/index.ts'
import type {
  RuntimeModel,
  RuntimeOutcome,
  RuntimeResult,
  RuntimeRunInput,
  RuntimeToolRegistry,
} from '../../types/index.ts'
import {
  buildFailureResult,
  buildSuccessResult,
  messageOf,
} from '../../utils/index.ts'
import { completeModelStep } from '../model/index.ts'
import { createToolRegistry } from '../tool-registry/index.ts'

/** Runs the mechanical tool-call loop for one input message list. */
export async function runRuntime(
  model: RuntimeModel,
  maxSteps: number,
  input: RuntimeRunInput,
): Promise<RuntimeResult<RuntimeOutcome>> {
  if (input.messages.length === 0) {
    return buildFailureResult(RUNTIME_CODE.INVALID_INPUT, 'messages must be non-empty')
  }
  const messages: LLMMessage[] = [...input.messages]
  let registry: RuntimeToolRegistry
  try {
    registry = createToolRegistry(input.toolsets ?? [])
  } catch (error) {
    return buildFailureResult(RUNTIME_CODE.INVALID_INPUT, messageOf(error))
  }
  const definitions = registry.definitions()
  for (let step = 1; step <= maxSteps; step += 1) {
    const modelStep = await completeModelStep(model, messages, definitions)
    if (!modelStep.ok) {
      return buildFailureResult(RUNTIME_CODE.LLM_FAILED, modelStep.reason)
    }
    if (modelStep.toolCalls.length === 0) {
      if (modelStep.text.trim().length === 0) {
        return buildFailureResult(
          RUNTIME_CODE.LLM_FAILED,
          'model returned no final text',
        )
      }
      messages.push({ role: 'assistant', content: modelStep.text })
      return buildSuccessResult({
        messages,
        text: modelStep.text,
        steps: step,
      })
    }
    messages.push({
      role: 'assistant',
      ...(modelStep.text.length > 0 ? { content: modelStep.text } : {}),
      toolCalls: modelStep.toolCalls,
    })
    for (const call of modelStep.toolCalls) {
      let toolResult: unknown
      try {
        toolResult = await registry.execute(call.name, call.arguments)
      } catch (error) {
        toolResult = buildFailureResult(RUNTIME_CODE.TOOL_FAILED, messageOf(error))
      }
      messages.push({
        role: 'tool',
        toolCallId: call.id,
        content: JSON.stringify(toolResult) ?? 'null',
      })
    }
  }
  return buildFailureResult(
    RUNTIME_CODE.STEP_LIMIT,
    `runtime exceeded ${maxSteps} model steps`,
  )
}
