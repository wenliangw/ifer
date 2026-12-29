import { MEMORY_SLUG } from '../constants/index.ts'
import { parseMemoryPrefix } from './paths.ts'

/** Resolves a scenario plus optional folder prefix to a validated listing prefix. */
export function resolveMemoryScopePrefix(scenario: string, prefix?: string): string | undefined {
  if (!MEMORY_SLUG.test(scenario)) {
    return undefined
  }
  if (prefix === undefined) {
    return `scenarios/${scenario}`
  }
  const parsed = parseMemoryPrefix(prefix)
  if (parsed === undefined || parsed[1] !== scenario) {
    return undefined
  }
  return prefix
}
