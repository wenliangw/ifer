import { randomUUID } from 'node:crypto'
import type { LLMMessage } from '@ifer-ai/llm'
import { RUNTIME_CODE } from '../../constants/index.ts'
import type {
  RuntimeModel,
  RuntimeOutcome,
  RuntimeResult,
  RuntimeRunInput,
  RuntimeToolRegistry,
  Session,
  SessionEventInput,
} from '../../types/index.ts'
import {
  buildFailureResult,
  buildSuccessResult,
  messageOf,
} from '../../utils/index.ts'
import { completeModelStep } from '../model/index.ts'
import { createToolRegistry } from '../tool-registry/index.ts'

async function appendSessionEvent(
  session: Session,
  event: SessionEventInput,
): Promise<string | undefined> {
  const result = await session.append(event)
  if (result.success) {
    return undefined
  }
  return `${result.code}: ${result.reason ?? ''}`
}

function sessionFailure(reason: string): RuntimeResult<RuntimeOutcome> {
  return buildFailureResult(RUNTIME_CODE.SESSION_FAILED, reason)
}

/** Runs the mechanical tool-call loop for one input message list. */
export async function runRuntime(
  model: RuntimeModel,
  maxSteps: number,
  input: RuntimeRunInput,
): Promise<RuntimeResult<RuntimeOutcome>> {
  if (input.messages.length === 0) {
    return buildFailureResult(RUNTIME_CODE.INVALID_INPUT, 'messages must be non-empty')
  }
  if (input.session === undefined && input.turnId !== undefined) {
    return buildFailureResult(
      RUNTIME_CODE.INVALID_INPUT,
      'turnId requires a session',
    )
  }
  if (input.session !== undefined && input.turnId === undefined) {
    return buildFailureResult(
      RUNTIME_CODE.INVALID_INPUT,
      'session requires a turnId',
    )
  }
  if (input.turnId !== undefined && input.turnId.trim().length === 0) {
    return buildFailureResult(
      RUNTIME_CODE.INVALID_INPUT,
      'turnId must be non-empty',
    )
  }
  const sessionContext =
    input.session !== undefined && input.turnId !== undefined
      ? { session: input.session, turnId: input.turnId }
      : undefined
  const messages: LLMMessage[] = [...input.messages]
  let registry: RuntimeToolRegistry
  try {
    registry = createToolRegistry(input.toolsets ?? [])
  } catch (error) {
    return buildFailureResult(RUNTIME_CODE.INVALID_INPUT, messageOf(error))
  }
  const definitions = registry.definitions()
  for (let step = 1; step <= maxSteps; step += 1) {
    const stepId = `step_${randomUUID()}`
    if (sessionContext !== undefined) {
      const request = {
        messages: [...messages],
        ...(definitions.length > 0 ? { tools: definitions } : {}),
      }
      const error = await appendSessionEvent(sessionContext.session, {
        type: 'step/requested',
        data: {
          turnId: sessionContext.turnId,
          stepId,
          index: step,
          request,
        },
      })
      if (error !== undefined) {
        return sessionFailure(error)
      }
    }
    const modelStep = await completeModelStep(model, messages, definitions)
    if (!modelStep.ok) {
      if (sessionContext !== undefined) {
        const error = await appendSessionEvent(sessionContext.session, {
          type: 'step/failed',
          data: {
            turnId: sessionContext.turnId,
            stepId,
            index: step,
            code: RUNTIME_CODE.LLM_FAILED,
            reason: modelStep.reason,
          },
        })
        if (error !== undefined) {
          return sessionFailure(error)
        }
      }
      return buildFailureResult(RUNTIME_CODE.LLM_FAILED, modelStep.reason)
    }
    if (modelStep.toolCalls.length === 0 && modelStep.text.trim().length === 0) {
      if (sessionContext !== undefined) {
        const error = await appendSessionEvent(sessionContext.session, {
          type: 'step/failed',
          data: {
            turnId: sessionContext.turnId,
            stepId,
            index: step,
            code: RUNTIME_CODE.LLM_FAILED,
            reason: 'model returned no final text',
          },
        })
        if (error !== undefined) {
          return sessionFailure(error)
        }
      }
      return buildFailureResult(
        RUNTIME_CODE.LLM_FAILED,
        'model returned no final text',
      )
    }
    if (sessionContext !== undefined) {
      const response = {
        text: modelStep.text,
        toolCalls: modelStep.toolCalls,
        ...(modelStep.finishReason !== undefined
          ? { finishReason: modelStep.finishReason }
          : {}),
        ...(modelStep.usage !== undefined ? { usage: modelStep.usage } : {}),
      }
      const error = await appendSessionEvent(sessionContext.session, {
        type: 'step/responded',
        data: {
          turnId: sessionContext.turnId,
          stepId,
          index: step,
          response,
        },
      })
      if (error !== undefined) {
        return sessionFailure(error)
      }
      if (modelStep.toolCalls.length === 0) {
        const completedError = await appendSessionEvent(sessionContext.session, {
          type: 'step/completed',
          data: {
            turnId: sessionContext.turnId,
            stepId,
            index: step,
          },
        })
        if (completedError !== undefined) {
          return sessionFailure(completedError)
        }
      }
    }
    if (modelStep.toolCalls.length === 0) {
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
      const content = JSON.stringify(toolResult) ?? 'null'
      if (sessionContext !== undefined) {
        const error = await appendSessionEvent(sessionContext.session, {
          type: 'tool/completed',
          data: {
            turnId: sessionContext.turnId,
            stepId,
            toolCallId: call.id,
            name: call.name,
            content,
          },
        })
        if (error !== undefined) {
          return sessionFailure(error)
        }
      }
      messages.push({
        role: 'tool',
        toolCallId: call.id,
        content,
      })
    }
    if (sessionContext !== undefined) {
      const error = await appendSessionEvent(sessionContext.session, {
        type: 'step/completed',
        data: {
          turnId: sessionContext.turnId,
          stepId,
          index: step,
        },
      })
      if (error !== undefined) {
        return sessionFailure(error)
      }
    }
  }
  return buildFailureResult(
    RUNTIME_CODE.STEP_LIMIT,
    `runtime exceeded ${maxSteps} model steps`,
  )
}
