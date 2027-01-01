import { describe, expect, test } from 'vitest'
import type { LLMMessage } from '@ifer-ai/llm'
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
})
