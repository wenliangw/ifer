import { CONFIG_CODE } from '../constants/codes.ts'
import type { Lookup } from '../types/lookup.ts'

/**
 * Walks a dot path. A missing final key and a non-mapping intermediate are different
 * failures, so a caller can tell "you asked for nothing" from "you asked wrongly".
 */
export function getPath(data: unknown, key: string): Lookup {
  const segments = segmentsOf(key)
  if (segments === undefined) {
    return { ok: false, reason: CONFIG_CODE.INVALID_PATH }
  }
  let cursor: unknown = data
  for (const segment of segments) {
    if (!isMapping(cursor)) {
      return { ok: false, reason: CONFIG_CODE.NOT_A_MAPPING }
    }
    if (!Object.hasOwn(cursor, segment)) {
      return { ok: false, reason: CONFIG_CODE.NOT_FOUND }
    }
    cursor = cursor[segment]
  }
  return { ok: true, value: cursor }
}

/** Splits a dot path. Returns undefined for an empty key or an empty segment. */
export function segmentsOf(key: string): string[] | undefined {
  if (key === '') {
    return undefined
  }
  const segments = key.split('.')
  return segments.some((segment) => segment.length === 0) ? undefined : segments
}

export function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
