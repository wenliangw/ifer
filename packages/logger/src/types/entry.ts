export type LogType = 'info' | 'warn' | 'error'

/** The whole payload. No timestamp, no scope, no level ordering: the host adds what it wants. */
export interface LogEntry {
  readonly code: number
  readonly message: string
  readonly type: LogType
}
export type Output = (entry: LogEntry) => void
