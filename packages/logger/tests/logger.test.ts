import { describe, expect, test } from 'vitest'
import { createLogger, toArray, toLines } from '../src/index.ts'
import type { LogEntry } from '../src/types/index.ts'

function capture(): { entries: LogEntry[]; logger: ReturnType<typeof createLogger> } {
  const entries: LogEntry[] = []
  const logger = createLogger({ output: toArray(entries) })
  return { entries, logger }
}

describe('entry shape', () => {
  test('each method emits an entry with code, message and type', () => {
    const { entries, logger } = capture()
    logger.info('TEST_LOADED', 'loaded')
    logger.warn('TEST_SLOW', 'slow')
    logger.error('TEST_BROKEN', 'broken')

    expect(entries).toEqual([
      { code: 'TEST_LOADED', message: 'loaded', type: 'info' },
      { code: 'TEST_SLOW', message: 'slow', type: 'warn' },
      { code: 'TEST_BROKEN', message: 'broken', type: 'error' },
    ])
  })

  test('an entry contains only the three fields, with no timestamp or scope', () => {
    const { entries, logger } = capture()
    logger.info('TEST_ONE', 'x')
    expect(Object.keys(entries[0] ?? {})).toEqual(['code', 'message', 'type'])
  })
})

describe('output', () => {
  test('the default output writes one JSON line to stderr', () => {
    const lines: string[] = []
    const original = process.stderr.write.bind(process.stderr)
    const spy = (chunk: string | Uint8Array): boolean => {
      lines.push(String(chunk))
      return true
    }
    process.stderr.write = spy as typeof process.stderr.write
    try {
      createLogger().warn('TEST_DISK_FULL', 'disk almost full')
    } finally {
      process.stderr.write = original
    }
    expect(JSON.parse(lines[0] ?? '{}')).toEqual({
      code: 'TEST_DISK_FULL',
      message: 'disk almost full',
      type: 'warn',
    })
  })

  test('toLines serializes each entry as one line', () => {
    const lines: string[] = []
    const logger = createLogger({ output: toLines((line) => lines.push(line)) })
    logger.info('TEST_A', 'a')
    logger.error('TEST_B', 'b')
    expect(lines.map((line) => JSON.parse(line))).toEqual([
      { code: 'TEST_A', message: 'a', type: 'info' },
      { code: 'TEST_B', message: 'b', type: 'error' },
    ])
  })

  test('a host can render as it likes: it receives plain data', () => {
    const rendered: string[] = []
    const logger = createLogger({
      output: (entry) => rendered.push(`[${entry.code}] ${entry.message.toUpperCase()}`),
    })
    logger.info('TEST_DEMO', 'hello')
    expect(rendered).toEqual(['[TEST_DEMO] HELLO'])
  })

  test('a host filters by not writing to its output', () => {
    const kept: LogEntry[] = []
    const logger = createLogger({
      output: (entry) => {
        if (entry.type === 'info') {
          return
        }
        kept.push(entry)
      },
    })
    logger.info('TEST_SKIP', 'skip me')
    logger.error('TEST_KEEP', 'keep me')
    expect(kept).toHaveLength(1)
  })
})