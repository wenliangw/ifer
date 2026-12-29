import type { MemoryToolDefinition } from '../types/index.ts'
import { MEMORY_KINDS } from './kinds.ts'
import { MEMORY_ENFORCEMENTS, MEMORY_STATUSES } from './records.ts'

const appliesSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    scenarios: { type: 'array', items: { type: 'string' } },
    nodes: { type: 'array', items: { type: 'string' } },
    tags: { type: 'array', items: { type: 'string' } },
    enforcement: { type: 'string', enum: [...MEMORY_ENFORCEMENTS] },
  },
}

const writeFieldsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    when: { type: 'array', items: { type: 'string' } },
    applies: appliesSchema,
    body: { type: 'string' },
    supersedes: { type: 'string' },
  },
}

const writeInputSchema = {
  ...writeFieldsSchema,
  required: ['body'],
}

const splitChildSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    slug: { type: 'string' },
    input: writeInputSchema,
  },
  required: ['slug', 'input'],
}

/** Model-facing definitions for the memory tools. */
export const MEMORY_TOOL_DEFINITIONS: readonly MemoryToolDefinition[] = [
  {
    name: 'memory_ls',
    description:
      'List immediate child folders and leaf summaries under a memory folder, without leaf bodies. Omit path to list the current memory tool scope. Call this before reading or writing.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: {
          type: 'string',
          description: 'Folder path relative to the memory root, e.g. scenarios/code/taste.',
        },
      },
    },
  },
  {
    name: 'memory_read',
    description:
      'Read one memory leaf, including its body and fingerprint. Use the fingerprint for memory_update or memory_split.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: {
          type: 'string',
          description: 'Leaf path relative to the memory root.',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'memory_search',
    description:
      'Literal search over memory path descriptions, bodies, and when clauses within the current memory tool scope. Use memory_ls first to navigate; use this when you know a keyword.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: {
          type: 'string',
          description: 'Literal text to find.',
        },
        kinds: {
          type: 'array',
          items: { type: 'string', enum: [...MEMORY_KINDS] },
          description: 'Optional kind filter.',
        },
        statuses: {
          type: 'array',
          items: { type: 'string', enum: [...MEMORY_STATUSES] },
          description: 'Optional status filter.',
        },
        caseSensitive: {
          type: 'boolean',
          description: 'Match case when true; default is false.',
        },
        limit: {
          type: 'integer',
          minimum: 0,
          description: 'Maximum number of matches.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'memory_write',
    description:
      'Create a new memory leaf at path. Use only for a new semantic area; never overwrite an existing leaf. The pipeline attaches source metadata.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: {
          type: 'string',
          description: 'New leaf path relative to the memory root.',
        },
        input: writeInputSchema,
      },
      required: ['path', 'input'],
    },
  },
  {
    name: 'memory_update',
    description:
      'Update an existing memory leaf. expectedFingerprint must match the latest memory_read. The existing provenance is preserved.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: {
          type: 'string',
          description: 'Existing leaf path relative to the memory root.',
        },
        expectedFingerprint: {
          type: 'string',
          description: 'Fingerprint from the latest memory_read of this leaf.',
        },
        patch: writeFieldsSchema,
      },
      required: ['path', 'expectedFingerprint', 'patch'],
    },
  },
  {
    name: 'memory_split',
    description:
      'Evolve an existing memory leaf into a folder of at least two child leaves; the old leaf is removed. expectedFingerprint must match the latest memory_read.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: {
          type: 'string',
          description: 'Existing leaf path to split.',
        },
        expectedFingerprint: {
          type: 'string',
          description: 'Fingerprint from the latest memory_read of this leaf.',
        },
        children: {
          type: 'array',
          minItems: 2,
          items: splitChildSchema,
        },
      },
      required: ['path', 'expectedFingerprint', 'children'],
    },
  },
]
