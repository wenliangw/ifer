import type { ToolCall, ToolCallDraft } from '../types/index.ts'

/**
 * Converts collected tool call drafts to final calls in index order. Returns undefined when
 * a call is missing its provider id or function name.
 */
export function assembledToolCalls(
  drafts: Map<number, ToolCallDraft>,
): ToolCall[] | undefined {
  const calls: ToolCall[] = []
  const entries = [...drafts.entries()].sort(([left], [right]) => left - right)
  for (const [, draft] of entries) {
    if (draft.id === '' || draft.name === '') {
      return undefined
    }
    calls.push({ id: draft.id, name: draft.name, arguments: draft.arguments })
  }
  return calls
}
