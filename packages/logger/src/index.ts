/**
 * @ifer/logger — emission only.
 *
 * A logger carries what happened and stops there. It does not style, translate, timestamp
 * or annotate; a host that wants any of that reads the entry and decides.
 */

export { createLogger } from './logger/logger.ts'
export { toArray, toLines, toStderr } from './output/index.ts'
export type { LogEntry, LogType, Output } from './types/entry.ts'
export type { Logger } from './types/logger.ts'
export type { LoggerOptions } from './logger/logger.ts'
