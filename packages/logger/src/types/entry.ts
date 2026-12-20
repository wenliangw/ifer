/** The three kinds of entry a logger emits. */
export type LogType = 'info' | 'warn' | 'error'

/**
 * One emitted record: the whole payload, with no timestamp or scope. A host that wants
 * either adds it on the way out.
 */
export interface LogEntry {
  /** Stable code chosen by the package that emitted the entry. */
  readonly code: string
  /** Message supplied by the emitter. */
  readonly message: string
  /** Which emission method produced this entry. */
  readonly type: LogType
}

/** Destination for emitted entries: a host renders, translates, filters or forwards them. */
export type Output = (entry: LogEntry) => void