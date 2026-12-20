import type { Output } from './entry.ts'

/** A minimal logger: three emission levels over one output. */
export interface Logger {
  /** Emits an entry of type `info`. */
  info(code: number, message: string): void
  /** Emits an entry of type `warn`. */
  warn(code: number, message: string): void
  /** Emits an entry of type `error`. */
  error(code: number, message: string): void
}

/** Options for `createLogger`. */
export interface LoggerOptions {
  /** Where entries go. Without one they are serialized to stderr as JSON lines. */
  readonly output?: Output
}