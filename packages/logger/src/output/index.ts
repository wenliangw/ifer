import type { LogEntry, Output } from '../types/entry.ts'

/** Writes one JSON object per entry to stderr; the default output. */
export function toStderr(entry: LogEntry): void {
  process.stderr.write(`${JSON.stringify(entry)}\n`)
}

/** Collects every entry into the given array. */
export function toArray(into: LogEntry[]): Output {
  return (entry: LogEntry): void => {
    into.push(entry)
  }
}

/** Writes one JSON object per entry through `write`. */
export function toLines(write: (line: string) => void): Output {
  return (entry: LogEntry): void => {
    write(`${JSON.stringify(entry)}\n`)
  }
}