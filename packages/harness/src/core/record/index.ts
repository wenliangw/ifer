import { MEMORY_PIPELINE_CODE } from '@ifer-ai/memory-pipeline'
import type { MemoryPipelineResult } from '@ifer-ai/memory-pipeline'
import type { Session, SessionEvent } from '@ifer-ai/runtime'
import type {
  RecordNode,
  RecordNodeOptions,
  RecordNodeOutcome,
} from '../../types/index.ts'

function invalidInput(reason: string): MemoryPipelineResult<RecordNodeOutcome> {
  return {
    success: false,
    data: null,
    code: MEMORY_PIPELINE_CODE.INVALID_INPUT,
    logType: 'error',
    reason,
  }
}

function turnIdOf(event: SessionEvent): string | undefined {
  if (event.type === 'session/started') {
    return undefined
  }
  return event.data.turnId
}

function resolveEvidence(session: Session, turnId: string): string | undefined {
  let responseEventId: string | undefined
  let completedEventId: string | undefined
  for (const event of session.events()) {
    if (turnIdOf(event) !== turnId) {
      continue
    }
    if (event.type === 'turn/completed') {
      completedEventId = event.eventId
    }
    if (event.type === 'step/responded') {
      responseEventId = event.eventId
    }
  }
  if (completedEventId === undefined) {
    return undefined
  }
  return responseEventId ?? completedEventId
}

/** Creates a minimal record node adapter over a memory pipeline. */
export function createRecordNode(options: RecordNodeOptions): RecordNode {
  return {
    run: async (input) => {
      if (options.scenario.trim().length === 0) {
        return invalidInput('scenario must be non-empty')
      }
      if (options.nodeId.trim().length === 0) {
        return invalidInput('nodeId must be non-empty')
      }
      if (input.candidate.trim().length === 0) {
        return invalidInput('candidate must be non-empty')
      }
      if (input.turnId.trim().length === 0) {
        return invalidInput('turnId must be non-empty')
      }
      if (input.evidence !== undefined && input.evidence.trim().length === 0) {
        return invalidInput('evidence must be non-empty when provided')
      }
      const evidence = input.evidence ?? resolveEvidence(input.session, input.turnId)
      if (evidence === undefined) {
        return invalidInput(
          `record node requires turn ${input.turnId} to be completed in the session`,
        )
      }
      const source = {
        thread: input.session.id,
        node: options.nodeId,
        evidence,
      }
      const result = await options.pipeline.process({
        scenario: options.scenario,
        candidate: input.candidate,
        source,
      })
      if (!result.success) {
        return result
      }
      return {
        ...result,
        data: {
          ...result.data,
          source,
        },
      }
    },
  }
}
