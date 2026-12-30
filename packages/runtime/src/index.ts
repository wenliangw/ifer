/**
 * @ifer-ai/runtime — neutral execution engine.
 *
 * Owns the mechanical loop: tool registry, model stepping, tool dispatch, tool-result
 * message flow, and the append-only session event log. It knows nothing about memory,
 * rules, roadmap, harnesses, hosts or UI.
 */

export { RUNTIME_CODE, SESSION_CODE } from './constants/index.ts'
export { createFileSessionStore, createRuntime, createToolRegistry } from './core/index.ts'
export type {
  Runtime,
  RuntimeCode,
  RuntimeModel,
  RuntimeOptions,
  RuntimeOutcome,
  RuntimeResult,
  RuntimeRunInput,
  RuntimeStepResult,
  RuntimeToolRegistry,
  RuntimeToolset,
  Session,
  SessionCode,
  SessionEvent,
  SessionEventBase,
  SessionEventDataMap,
  SessionEventInput,
  SessionEventType,
  SessionResult,
  SessionStartedData,
  SessionStep,
  SessionStepError,
  SessionStepRequest,
  SessionStepResponse,
  SessionStepStatus,
  SessionStore,
  SessionStoreOptions,
  SessionToolResult,
  StepCompletedData,
  StepFailedData,
  StepRequestedData,
  StepRespondedData,
  ToolCompletedData,
  TurnCompletedData,
  TurnFailedData,
  TurnStartedData,
} from './types/index.ts'
