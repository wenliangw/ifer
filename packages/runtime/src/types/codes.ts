import type { RUNTIME_CODE } from '../constants/index.ts'

/** A stable code carried by a runtime result or tool failure content. */
export type RuntimeCode = (typeof RUNTIME_CODE)[keyof typeof RUNTIME_CODE]
