import { describe, expect, test } from 'vitest'
import type { LLMMessage, ToolDefinition } from '@ifer-ai/llm'
import type { MemoryLeaf } from '@ifer-ai/memory'
import { createContext } from '../src/index.ts'

function leaf(overrides: Partial<MemoryLeaf> = {}): MemoryLeaf {
  return {
    path: 'scenarios/code/convention/example.md',
    scenario: 'code',
    kind: 'convention',
    when: ['when writing code'],
    applies: {
      nodes: ['implement'],
      tags: ['style'],
      enforcement: 'must',
    },
    status: 'active',
    archive: false,
    author: 'agent',
    created: '2027-01-01T00:00:00.000Z',
    updated: '2027-01-01T00:00:00.000Z',
    revision: 1,
    body: 'Use files.',
    fingerprint: '0'.repeat(64),
    ...overrides,
  }
}

const messages: readonly LLMMessage[] = [
  { role: 'assistant', content: 'Earlier answer.' },
  { role: 'user', content: 'Next question.' },
]

describe('context', () => {
  test('prepends instructions without changing history', () => {
    const context = createContext()
    const outcome = context.assemble({
      instructions: 'Be helpful.',
      messages,
    })
    expect(outcome.messages).toEqual([
      { role: 'system', content: 'Be helpful.' },
      ...messages,
    ])
  })

  test('renders candidate memory in order into the system message', () => {
    const first = leaf()
    const second = leaf({
      path: 'scenarios/code/taste/preference.md',
      kind: 'taste',
      applies: { enforcement: 'should' },
      when: ['when choosing a style'],
      body: 'Prefer small components.',
    })
    const context = createContext()
    const outcome = context.assemble({
      instructions: 'Be helpful.',
      messages,
      candidates: [first, second],
    })
    expect(outcome.messages.slice(1)).toEqual(messages)
    const system = outcome.messages[0]
    expect(system?.role).toBe('system')
    if (system?.role === 'system') {
      expect(system.content).toContain('Be helpful.')
      expect(system.content).toContain('## Applicable memory')
      expect(system.content).toContain('### scenarios/code/convention/example.md')
      expect(system.content).toContain('Enforcement: must')
      expect(system.content).toContain('When: when writing code')
      expect(system.content).toContain('Use files.')
      expect(system.content).toContain('### scenarios/code/taste/preference.md')
      expect(system.content).toContain('Enforcement: should')
      expect(system.content).toContain('Prefer small components.')
      expect(system.content.indexOf('example.md')).toBeLessThan(
        system.content.indexOf('preference.md'),
      )
    }
  })

  test('validates the assembled context and tool definitions against a model budget', () => {
    const context = createContext()
    const tool: ToolDefinition = {
      name: 'echo',
      description: 'Echo text.',
      parameters: { type: 'object' },
    }
    const input = {
      instructions: 'Be helpful.',
      messages,
      candidates: [leaf()],
      budget: { contextLength: 4000, maxOutputTokens: 500 },
    }
    const withoutTools = context.validate(input)
    expect(withoutTools.ok).toBe(true)
    expect(withoutTools.inputBudget).toBe(3500)
    expect(withoutTools.inputTokens).toBeGreaterThan(0)

    const withTools = context.validate({ ...input, tools: [tool] })
    expect(withTools.inputTokens).toBeGreaterThan(withoutTools.inputTokens)
    expect(withTools.ok).toBe(true)
  })

  test('rejects a context that exceeds or has an invalid model budget', () => {
    const context = createContext()
    const oversized = context.validate({
      instructions: 'Be helpful.',
      messages: [{ role: 'user', content: 'x'.repeat(300) }],
      budget: { contextLength: 200, maxOutputTokens: 100 },
    })
    expect(oversized.ok).toBe(false)
    expect(oversized.reason).toContain('exceed')

    const invalid = context.validate({
      instructions: '',
      messages: [],
      budget: { contextLength: 100, maxOutputTokens: 100 },
    })
    expect(invalid.ok).toBe(false)
    expect(invalid.reason).toContain('less than')
  })
})
