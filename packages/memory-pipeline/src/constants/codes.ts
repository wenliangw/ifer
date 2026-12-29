/**
 * Codes carried by a `MemoryPipelineResult`.
 *
 * All codes are uppercase and prefixed with `MEMORY_PIPELINE_`.
 */
export const MEMORY_PIPELINE_CODE = {
  /** The operation succeeded; the outcome says whether it wrote, updated, split, or skipped. */
  SUCCESS: 'MEMORY_PIPELINE_SUCCESS',
  /** The pipeline input is missing or invalid. */
  INVALID_INPUT: 'MEMORY_PIPELINE_INVALID_INPUT',
  /** The configured skill or one of its required rule documents could not be loaded. */
  SKILL_FAILED: 'MEMORY_PIPELINE_SKILL_FAILED',
  /** The model stream failed, returned no final text, or exceeded the tool-call step limit. */
  LLM_FAILED: 'MEMORY_PIPELINE_LLM_FAILED',
  /** A memory tool failed unexpectedly while executing an operation. */
  MEMORY_FAILED: 'MEMORY_PIPELINE_MEMORY_FAILED',
} as const
