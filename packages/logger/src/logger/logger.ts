import { toStderr } from '../output/index.ts'
import type { LogEntry, LogType } from '../types/entry.ts'
import type { Logger, LoggerOptions } from '../types/logger.ts'

/**
 * Creates a logger that forwards each entry to `options.output`, defaulting to `toStderr`.
 * Emission only: it does not filter, timestamp or render entries.
 */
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