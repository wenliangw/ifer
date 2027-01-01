import { createConservativeTokenizer } from '@ifer-ai/llm'
import type { Tokenizer } from '@ifer-ai/llm'
import type { MemoryLeaf } from '@ifer-ai/memory'
import type {
  Context,
  ContextInput,
  ContextOptions,
  ContextOutcome,
  ContextValidation,
  ContextValidationInput,
} from '../../types/index.ts'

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

function validate(
  input: ContextValidationInput,
  tokenizer: Tokenizer,
): ContextValidation {
  const { contextLength, maxOutputTokens } = input.budget
  const inputBudget = Math.max(0, contextLength - maxOutputTokens)
  if (
    !Number.isInteger(contextLength) ||
    contextLength <= 0 ||
    !Number.isInteger(maxOutputTokens) ||
    maxOutputTokens <= 0
  ) {
    return {
      ok: false,
      inputTokens: 0,
      inputBudget,
      contextLength,
      maxOutputTokens,
      reason: 'contextLength and maxOutputTokens must be positive integers',
    }
  }
  if (inputBudget <= 0) {
    return {
      ok: false,
      inputTokens: 0,
      inputBudget,
      contextLength,
      maxOutputTokens,
      reason: 'maxOutputTokens must be less than contextLength',
    }
  }
  const { messages } = assemble(input)
  const inputTokens = tokenizer.countRequest({
    messages,
    ...(input.tools !== undefined ? { tools: input.tools } : {}),
  })
  if (inputTokens > inputBudget) {
    return {
      ok: false,
      inputTokens,
      inputBudget,
      contextLength,
      maxOutputTokens,
      reason: 'input tokens exceed the model context budget',
    }
  }
  return {
    ok: true,
    inputTokens,
    inputBudget,
    contextLength,
    maxOutputTokens,
  }
}

/** Creates a minimal deterministic context assembler and validator. */
export function createContext(options: ContextOptions = {}): Context {
  const tokenizer = options.tokenizer ?? createConservativeTokenizer()
  return {
    assemble,
    validate: (input) => validate(input, tokenizer),
  }
}
