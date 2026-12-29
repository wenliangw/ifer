import type { LLM_CODE } from '../constants/codes.ts'

/** A stable code carried by an error chunk: every value is `LLM_*`. */
export type LLMCode = (typeof LLM_CODE)[keyof typeof LLM_CODE]
