import { MEMORY_CODE } from '@ifer-ai/memory'
import type { MemoryLeaf, MemoryResult } from '@ifer-ai/memory'
import { MEMORY_PIPELINE_CODE } from '@ifer-ai/memory-pipeline'
import type { MemoryPipelineResult } from '@ifer-ai/memory-pipeline'
import type { Session, SessionEvent } from '@ifer-ai/runtime'
import type {
  HarnessMemoryInput,
  HarnessMemoryOptions,
  HarnessMemoryOutcome,
  HarnessRouteMemoryInput,
  HarnessRouteMemoryResult,
} from '../../types/index.ts'

function invalidInput(reason: string): MemoryPipelineResult<HarnessMemoryOutcome> {
  return {
    success: false,
    data: null,
    code: MEMORY_PIPELINE_CODE.INVALID_INPUT,
    logType: 'error',
    reason,
  }
}

function invalidRouteInput(reason: string): MemoryResult<readonly MemoryLeaf[]> {
  return {
    success: false,
    data: null,
    code: MEMORY_CODE.INVALID_INPUT,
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

/** Curates one explicit candidate through the harness's configured memory pipeline. */
export async function curateHarnessMemory(
  memory: HarnessMemoryOptions | undefined,
  input: HarnessMemoryInput,
): Promise<MemoryPipelineResult<HarnessMemoryOutcome>> {
  if (memory === undefined) {
    return invalidInput('memory is not configured for this harness')
  }
  if (memory.scenario.trim().length === 0) {
    return invalidInput('scenario must be non-empty')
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
      `memory curation requires turn ${input.turnId} to be completed in the session`,
    )
  }
  const source = {
    thread: input.session.id,
    evidence,
  }
  const result = await memory.pipeline.process({
    scenario: memory.scenario,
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
}

/** Returns routed memory candidates; the context layer decides what to inject. */
export async function routeHarnessMemory(
  memory: HarnessMemoryOptions | undefined,
  input: HarnessRouteMemoryInput,
): Promise<HarnessRouteMemoryResult> {
  if (memory === undefined) {
    return invalidRouteInput('memory is not configured for this harness')
  }
  return memory.store.route({
    scenario: memory.scenario,
    node: input.node,
    ...(input.prefix !== undefined ? { prefix: input.prefix } : {}),
  })
}
