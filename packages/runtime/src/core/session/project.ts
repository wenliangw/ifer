import type { LLMMessage } from '@ifer-ai/llm'
import type { SessionEvent, SessionStep } from '../../types/index.ts'

/** Derives user/assistant/tool messages from the session event log. */
export function messagesFromEvents(events: readonly SessionEvent[]): readonly LLMMessage[] {
  const messages: LLMMessage[] = []
  for (const event of events) {
    if (event.type === 'turn/started') {
      messages.push(event.data.message)
      continue
    }
    if (event.type === 'step/responded') {
      const response = event.data.response
      messages.push({
        role: 'assistant',
        ...(response.text.length > 0 ? { content: response.text } : {}),
        ...(response.toolCalls.length > 0 ? { toolCalls: response.toolCalls } : {}),
      })
      continue
    }
    if (event.type === 'tool/completed') {
      messages.push({
        role: 'tool',
        toolCallId: event.data.toolCallId,
        content: event.data.content,
      })
    }
  }
  return messages
}

/** Derives read-only step views from the session event log. */
export function stepsFromEvents(events: readonly SessionEvent[]): readonly SessionStep[] {
  const steps: SessionStep[] = []
  for (const event of events) {
    if (event.type === 'step/requested') {
      steps.push({
        stepId: event.data.stepId,
        turnId: event.data.turnId,
        index: event.data.index,
        status: 'requested',
        request: event.data.request,
        toolResults: [],
      })
      continue
    }
    if (
      event.type === 'step/responded' ||
      event.type === 'tool/completed' ||
      event.type === 'step/completed' ||
      event.type === 'step/failed'
    ) {
      const index = steps.findIndex((step) => step.stepId === event.data.stepId)
      const step = steps[index]
      if (step === undefined) {
        continue
      }
      if (event.type === 'step/responded') {
        steps[index] = {
          ...step,
          status: 'responded',
          response: event.data.response,
        }
        continue
      }
      if (event.type === 'tool/completed') {
        steps[index] = {
          ...step,
          toolResults: [
            ...step.toolResults,
            {
              toolCallId: event.data.toolCallId,
              name: event.data.name,
              content: event.data.content,
            },
          ],
        }
        continue
      }
      if (event.type === 'step/completed') {
        steps[index] = { ...step, status: 'completed' }
        continue
      }
      steps[index] = {
        ...step,
        status: 'failed',
        error: {
          code: event.data.code,
          ...(event.data.reason !== undefined ? { reason: event.data.reason } : {}),
        },
      }
    }
  }
  return steps
}
