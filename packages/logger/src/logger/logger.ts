import type { LogEntry, LogType, Output } from '../types/entry.ts'
import { toStderr } from '../output/index.ts'
import type { Logger } from '../types/logger.ts'

export interface LoggerOptions {
  /** Where entries go. Without one they are serialized to stderr. */
  readonly output?: Output
}
export function createLogger(options: LoggerOptions = {}): Logger {
  const output = options.output ?? toStderr

  function emit(type: LogType, code: number, message: string): void {
    const entry: LogEntry = { code, message, type }
    output(entry)
  }

  return {
    info(code: number, message: string): void {
      emit('info', code, message)
    },
    warn(code: number, message: string): void {
      emit('warn', code, message)
    },
    error(code: number, message: string): void {
      emit('error', code, message)
    },
  }
}
