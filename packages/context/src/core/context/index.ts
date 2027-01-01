import type { MemoryLeaf } from '@ifer-ai/memory'
import type { Context, ContextInput, ContextOutcome } from '../../types/index.ts'

function renderCandidates(candidates: readonly MemoryLeaf[]): string {
  const blocks = candidates.map((leaf) => {
    const lines = [
      `### ${leaf.path}`,
      `Enforcement: ${leaf.applies.enforcement ?? 'info'}`,
    ]
    if (leaf.when.length > 0) {
      lines.push(`When: ${leaf.when.join('; ')}`)
    }
    if (leaf.body.length > 0) {
      lines.push('', leaf.body)
    }
    return lines.join('\n')
  })
  return `## Applicable memory\n\n${blocks.join('\n\n')}`
}

function assemble(input: ContextInput): ContextOutcome {
  const sections: string[] = []
  if (input.instructions.length > 0) {
    sections.push(input.instructions)
  }
  if (input.candidates !== undefined && input.candidates.length > 0) {
    sections.push(renderCandidates(input.candidates))
  }
  const system = sections.join('\n\n')
  return {
    messages: [{ role: 'system', content: system }, ...input.messages],
  }
}

/** Creates a minimal deterministic context assembler. */
export function createContext(): Context {
  return { assemble }
}
