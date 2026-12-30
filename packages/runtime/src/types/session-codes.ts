import type { SESSION_CODE } from '../constants/index.ts'

/** A stable code carried by a session result. */
export type SessionCode = (typeof SESSION_CODE)[keyof typeof SESSION_CODE]
