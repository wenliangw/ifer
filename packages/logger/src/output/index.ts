import type { LogEntry, Output } from '../types/entry.ts'

/** The default: structured data, one JSON object per line, on stderr. */
export function toStderr(entry: LogEntry): void {
  process.stderr.write(`${JSON.stringify(entry)}\n`)
}
export function toArray(into: LogEntry[]): Output {
  return (entry: LogEntry): void => {
    into.push(entry)
  }
}
export function toLines(write: (line: string) => void): Output {
  return (entry: LogEntry): void => {
    write(`${JSON.stringify(entry)}\n`)
  }
}
