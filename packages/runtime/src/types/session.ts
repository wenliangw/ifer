import type {
  LLMFinishReason,
  LLMMessage,
  LLMUsage,
  ToolCall,
  ToolDefinition,
} from '@ifer-ai/llm'
import type { LogResult } from '@ifer-ai/logger/types'
import type { SessionCode } from './session-codes.ts'

/** The exact model request captured by one step. */
export interface SessionStepRequest {
  readonly messages: readonly LLMMessage[]
  readonly tools?: readonly ToolDefinition[]
}

/** The final model response captured by one step. */
export interface SessionStepResponse {
  readonly text: string
  readonly toolCalls: readonly ToolCall[]
  readonly finishReason?: LLMFinishReason
  readonly usage?: LLMUsage
}

/** One tool result observed inside a step. */
export interface SessionToolResult {
  readonly toolCallId: string
  readonly name: string
  readonly content: string
}

/** One step-level error. */
export interface SessionStepError {
  readonly code: string
  readonly reason?: string
}

/** Current status of a step, derived from the event log. */
export type SessionStepStatus = 'requested' | 'responded' | 'completed' | 'failed'

/** Derived read-only view of one runtime step. */
export interface SessionStep {
  readonly stepId: string
  readonly turnId: string
  readonly index: number
  readonly status: SessionStepStatus
  readonly request: SessionStepRequest
  readonly response?: SessionStepResponse
  readonly toolResults: readonly SessionToolResult[]
  readonly error?: SessionStepError
}

/** Payload of `session/started`. */
export interface SessionStartedData {
  readonly version: 1
}

/** Payload of `turn/started`. */
export interface TurnStartedData {
  readonly turnId: string
  readonly message: LLMMessage
}

/** Payload of `step/requested`. */
export interface StepRequestedData {
  readonly turnId: string
  readonly stepId: string
  readonly index: number
  readonly request: SessionStepRequest
}

/** Payload of `step/responded`. */
export interface StepRespondedData {
  readonly turnId: string
  readonly stepId: string
  readonly index: number
  readonly response: SessionStepResponse
}

/** Payload of `tool/completed`. */
export interface ToolCompletedData {
  readonly turnId: string
  readonly stepId: string
  readonly toolCallId: string
  readonly name: string
  readonly content: string
}

/** Payload of `step/completed`. */
export interface StepCompletedData {
  readonly turnId: string
  readonly stepId: string
  readonly index: number
}

/** Payload of `step/failed`. */
export interface StepFailedData {
  readonly turnId: string
  readonly stepId: string
  readonly index: number
  readonly code: string
  readonly reason?: string
}

/** Payload of `turn/completed`. */
export interface TurnCompletedData {
  readonly turnId: string
}

/** Payload of `turn/failed`. */
export interface TurnFailedData {
  readonly turnId: string
  readonly code: string
  readonly reason?: string
}

/** Payloads keyed by event type. */
export interface SessionEventDataMap {
  'session/started': SessionStartedData
  'turn/started': TurnStartedData
  'step/requested': StepRequestedData
  'step/responded': StepRespondedData
  'tool/completed': ToolCompletedData
  'step/completed': StepCompletedData
  'step/failed': StepFailedData
  'turn/completed': TurnCompletedData
  'turn/failed': TurnFailedData
}

/** Names of session events. */
export type SessionEventType = keyof SessionEventDataMap

/** An event before the store assigns its id, sequence and timestamp. */
export type SessionEventInput = {
  [Type in SessionEventType]: {
    readonly type: Type
    readonly data: SessionEventDataMap[Type]
  }
}[SessionEventType]

/** Fields every stored event carries. */
export interface SessionEventBase {
  readonly sessionId: string
  readonly eventId: string
  readonly seq: number
  readonly timestamp: string
}

/** One stored session event. */
export type SessionEvent = {
  [Type in SessionEventType]: SessionEventBase & {
    readonly type: Type
    readonly data: SessionEventDataMap[Type]
  }
}[SessionEventType]

/** Result of a session store operation. */
export type SessionResult<T> =
  | (LogResult & {
      readonly success: true
      readonly data: T
      readonly code: SessionCode
    })
  | (LogResult & {
      readonly success: false
      readonly data: null
      readonly code: SessionCode
    })

/** Append-only session event log with derived message and step projections. */
export interface Session {
  readonly id: string
  /** Returns a snapshot of the current events. */
  events(): readonly SessionEvent[]
  /** Derives user/assistant/tool messages from the event log. */
  messages(): readonly LLMMessage[]
  /** Derives step views from the event log. */
  steps(): readonly SessionStep[]
  /** Appends one event; the store assigns its id, sequence and timestamp. */
  append(event: SessionEventInput): Promise<SessionResult<SessionEvent>>
}

/** Options for the file-backed session store. */
export interface SessionStoreOptions {
  readonly root: string
}

/** Persistence boundary for sessions. */
export interface SessionStore {
  create(): Promise<SessionResult<Session>>
  open(id: string): Promise<SessionResult<Session>>
}
