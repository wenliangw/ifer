/**
 * Codes carried by a `RuntimeResult`.
 *
 * All codes are uppercase and prefixed with `RUNTIME_`.
 */
export const RUNTIME_CODE = {
  /** The run completed with a final model response. */
  SUCCESS: 'RUNTIME_SUCCESS',
  /** The run input was missing, empty, or produced duplicate tool definitions. */
  INVALID_INPUT: 'RUNTIME_INVALID_INPUT',
  /** The model stream failed or produced no final text. */
  LLM_FAILED: 'RUNTIME_LLM_FAILED',
  /** A tool threw while executing; this failure is sent back as tool content. */
  TOOL_FAILED: 'RUNTIME_TOOL_FAILED',
  /** The run reached its maximum number of model steps without a final response. */
  STEP_LIMIT: 'RUNTIME_STEP_LIMIT',
  /** The session event log could not be written while integrating a run. */
  SESSION_FAILED: 'RUNTIME_SESSION_FAILED',
} as const
