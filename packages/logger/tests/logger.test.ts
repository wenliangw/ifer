import { describe, expect, test } from 'vitest'
import { createLogger, toArray, toLines } from '../src/index.ts'
import type { LogEntry } from '../src/types/index.ts'

function capture(): { entries: LogEntry[]; logger: ReturnType<typeof createLogger> } {
  const entries: LogEntry[] = []
  const logger = createLogger({ output: toArray(entries) })
  return { entries, logger }
}

describe('entry shape', () => {
  test('三个方法各自产出一条 code/message/type', () => {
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

  test('entry 只含三个字段，不夹带时间或作用域', () => {
    const { entries, logger } = capture()
    logger.info('TEST_ONE', 'x')
    expect(Object.keys(entries[0] ?? {})).toEqual(['code', 'message', 'type'])
  })
})

describe('output', () => {
  test('默认输出一行 JSON 到 stderr', () => {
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

  test('toLines 把每条记录序列化成一行', () => {
    const lines: string[] = []
    const logger = createLogger({ output: toLines((line) => lines.push(line)) })
    logger.info('TEST_A', 'a')
    logger.error('TEST_B', 'b')
    expect(lines.map((line) => JSON.parse(line))).toEqual([
      { code: 'TEST_A', message: 'a', type: 'info' },
      { code: 'TEST_B', message: 'b', type: 'error' },
    ])
  })

  test('host 可以决定怎么渲染：拿到的就是数据', () => {
    const rendered: string[] = []
    const logger = createLogger({
      output: (entry) => rendered.push(`[${entry.code}] ${entry.message.toUpperCase()}`),
    })
    logger.info('TEST_DEMO', 'hello')
    expect(rendered).toEqual(['[TEST_DEMO] HELLO'])
  })

  test('滤掉 info 的 host 只是不往 output 里写', () => {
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