import type { MEMORY_CODE } from '../constants/index.ts'

/** A stable code carried by a memory result. */
export type MemoryCode = (typeof MEMORY_CODE)[keyof typeof MEMORY_CODE]
