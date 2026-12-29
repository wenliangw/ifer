/** Codes carried by memory results. */
export const MEMORY_CODE = {
  SUCCESS: 'MEMORY_SUCCESS',
  INVALID_INPUT: 'MEMORY_INVALID_INPUT',
  INVALID_PATH: 'MEMORY_INVALID_PATH',
  INVALID_RECORD: 'MEMORY_INVALID_RECORD',
  NOT_FOUND: 'MEMORY_NOT_FOUND',
  ALREADY_EXISTS: 'MEMORY_ALREADY_EXISTS',
  CONFLICT: 'MEMORY_CONFLICT',
  READ_FAILED: 'MEMORY_READ_FAILED',
  WRITE_FAILED: 'MEMORY_WRITE_FAILED',
} as const

/** The six prose memory kinds. */
export const MEMORY_KINDS = [
  'cognition',
  'decision',
  'taste',
  'correction',
  'tool',
  'convention',
] as const

export const MEMORY_SCOPES = ['scenario', 'project'] as const
export const MEMORY_STATUSES = ['pending', 'active', 'superseded', 'retired'] as const
export const MEMORY_AUTHORS = ['user', 'agent'] as const
export const MEMORY_ENFORCEMENTS = ['must', 'should', 'info'] as const

export const MEMORY_ID_PREFIX = 'mem_'
export const MEMORY_RECORD_EXTENSION = '.md'
