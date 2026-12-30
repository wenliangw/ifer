import type { SessionEvent } from '../../types/index.ts'
import { isRecord } from '../../utils/index.ts'

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string'
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
}

function isToolCall(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNonEmptyString(value['id']) &&
    isNonEmptyString(value['name']) &&
    typeof value['arguments'] === 'string'
  )
}

function isToolDefinition(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNonEmptyString(value['name']) &&
    typeof value['description'] === 'string' &&
    isRecord(value['parameters'])
  )
}

function isMessage(value: unknown): boolean {
  if (!isRecord(value)) {
    return false
  }
  const role = value['role']
  if (role === 'system' || role === 'user') {
    return typeof value['content'] === 'string'
  }
  if (role === 'assistant') {
    if (value['content'] !== undefined && typeof value['content'] !== 'string') {
      return false
    }
    if (value['toolCalls'] !== undefined) {
      return Array.isArray(value['toolCalls']) && value['toolCalls'].every(isToolCall)
    }
    return true
  }
  if (role === 'tool') {
    return isNonEmptyString(value['toolCallId']) && typeof value['content'] === 'string'
  }
  return false
}

function isUsage(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value['inputTokens'] === 'number' &&
    typeof value['outputTokens'] === 'number'
  )
}

function isStepRequest(value: unknown): boolean {
  if (!isRecord(value) || !Array.isArray(value['messages'])) {
    return false
  }
  if (!value['messages'].every(isMessage)) {
    return false
  }
  if (value['tools'] === undefined) {
    return true
  }
  return Array.isArray(value['tools']) && value['tools'].every(isToolDefinition)
}

function isStepResponse(value: unknown): boolean {
  if (!isRecord(value) || typeof value['text'] !== 'string') {
    return false
  }
  if (!Array.isArray(value['toolCalls']) || !value['toolCalls'].every(isToolCall)) {
    return false
  }
  if (!isOptionalString(value['finishReason'])) {
    return false
  }
  return value['usage'] === undefined || isUsage(value['usage'])
}

function isUserMessage(value: unknown): boolean {
  return isRecord(value) && value['role'] === 'user' && typeof value['content'] === 'string'
}

/** Checks whether `id` is a safe file-backed session id. */
export function isSessionId(id: string): boolean {
  return /^session-[0-9a-f-]+$/.test(id)
}

function isValidData(type: string, data: Record<string, unknown>): boolean {
  if (type === 'session/started') {
    return data['version'] === 1
  }
  if (type === 'turn/started') {
    return isNonEmptyString(data['turnId']) && isUserMessage(data['message'])
  }
  if (type === 'step/requested') {
    return (
      isNonEmptyString(data['turnId']) &&
      isNonEmptyString(data['stepId']) &&
      isPositiveInteger(data['index']) &&
      isStepRequest(data['request'])
    )
  }
  if (type === 'step/responded') {
    return (
      isNonEmptyString(data['turnId']) &&
      isNonEmptyString(data['stepId']) &&
      isPositiveInteger(data['index']) &&
      isStepResponse(data['response'])
    )
  }
  if (type === 'tool/completed') {
    return (
      isNonEmptyString(data['turnId']) &&
      isNonEmptyString(data['stepId']) &&
      isNonEmptyString(data['toolCallId']) &&
      isNonEmptyString(data['name']) &&
      typeof data['content'] === 'string'
    )
  }
  if (type === 'step/completed') {
    return (
      isNonEmptyString(data['turnId']) &&
      isNonEmptyString(data['stepId']) &&
      isPositiveInteger(data['index'])
    )
  }
  if (type === 'step/failed') {
    return (
      isNonEmptyString(data['turnId']) &&
      isNonEmptyString(data['stepId']) &&
      isPositiveInteger(data['index']) &&
      isNonEmptyString(data['code']) &&
      isOptionalString(data['reason'])
    )
  }
  if (type === 'turn/completed') {
    return isNonEmptyString(data['turnId'])
  }
  if (type === 'turn/failed') {
    return (
      isNonEmptyString(data['turnId']) &&
      isNonEmptyString(data['code']) &&
      isOptionalString(data['reason'])
    )
  }
  return false
}

/** Parses one JSONL line into a validated session event. */
export function parseSessionEventLine(
  line: string,
  sessionId: string,
  expectedSeq: number,
): SessionEvent | undefined {
  let raw: unknown
  try {
    raw = JSON.parse(line)
  } catch {
    return undefined
  }
  if (
    !isRecord(raw) ||
    raw['sessionId'] !== sessionId ||
    !isNonEmptyString(raw['eventId']) ||
    raw['seq'] !== expectedSeq ||
    !isNonEmptyString(raw['timestamp']) ||
    !isNonEmptyString(raw['type']) ||
    !isRecord(raw['data'])
  ) {
    return undefined
  }
  if (!isValidData(raw['type'], raw['data'])) {
    return undefined
  }
  return raw as unknown as SessionEvent
}
