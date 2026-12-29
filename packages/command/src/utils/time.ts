import { performance } from 'node:perf_hooks'

/** Rounded milliseconds elapsed since a `performance.now()` timestamp. */
export function elapsedMs(startedAt: number): number {
  return Math.max(0, Math.round(performance.now() - startedAt))
}
