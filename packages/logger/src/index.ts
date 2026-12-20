/**
 * @ifer-ai/logger — emission only.
 *
 * A logger carries what happened and stops there. It does not style, translate, timestamp
 * or annotate; a host that wants any of that reads the entry and decides.
 *
 * Types are exported separately from `@ifer-ai/logger/types`.
 */

export { createLogger } from './logger/logger.ts'
export { toArray, toLines, toStderr } from './output/index.ts'