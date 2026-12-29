import type { COMMAND_CODE } from '../constants/codes.ts'

/** A stable code carried by a command result. */
export type CommandCode = (typeof COMMAND_CODE)[keyof typeof COMMAND_CODE]
