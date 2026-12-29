import { isRecord, messageOf } from '../utils/index.ts'

/** Extracts and parses the first JSON object in a model response. */
export function parseJsonObject(text: string): Record<string, unknown> {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) {
    throw new Error('response does not contain a JSON object')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text.slice(start, end + 1))
  } catch (error) {
    throw new Error(`response is not valid JSON: ${messageOf(error)}`)
  }
  if (!isRecord(parsed)) {
    throw new Error('response JSON must be an object')
  }
  return parsed
}
