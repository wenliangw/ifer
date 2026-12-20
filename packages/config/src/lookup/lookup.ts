import { CONFIG_CODE } from '../codes/codes.ts'
import type { Lookup } from './types/lookup.ts'

/**
 * Walks a dot path. A missing final key and a non-mapping intermediate are different
 * failures, so a caller can tell "you asked for nothing" from "you asked wrongly".
 */
export function getPath(data: unknown, key: string): Lookup {
  let cursor: unknown = data
  for (const segment of key.split('.')) {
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

/** `'llm.model'` becomes `['llm', 'model']`. */
export function segmentsOf(key: string): string[] {
  return key.split('.')
}

export function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
