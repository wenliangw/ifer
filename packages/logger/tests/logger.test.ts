import { describe, expect, test } from 'vitest'
import { createLogger, toArray, toLines, type LogEntry } from '../src/index.ts'

function capture(): { entries: LogEntry[]; logger: ReturnType<typeof createLogger> } {
  const entries: LogEntry[] = []
  const logger = createLogger({ output: toArray(entries) })
  return { entries, logger }
}

describe('entry shape', () => {
  test('三个方法各自产出一条 code/message/type', () => {
    const { entries, logger } = capture()
    logger.info(1001, 'loaded')
    logger.warn(1002, 'slow')
    logger.error(1003, 'broken')

    expect(entries).toEqual([
      { code: 1001, message: 'loaded', type: 'info' },
      { code: 1002, message: 'slow', type: 'warn' },
      { code: 1003, message: 'broken', type: 'error' },
    ])
  })

  test('entry 只含三个字段，不夹带时间或作用域', () => {
    const { entries, logger } = capture()
    logger.info(1, 'x')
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
      createLogger().warn(2001, 'disk almost full')
    } finally {
      process.stderr.write = original
    }
    expect(JSON.parse(lines[0] ?? '{}')).toEqual({ code: 2001, message: 'disk almost full', type: 'warn' })
  })

  test('toLines 把每条记录序列化成一行', () => {
    const lines: string[] = []
    const logger = createLogger({ output: toLines((line) => lines.push(line)) })
    logger.info(1, 'a')
    logger.error(2, 'b')
    expect(lines.map((line) => JSON.parse(line))).toEqual([
      { code: 1, message: 'a', type: 'info' },
      { code: 2, message: 'b', type: 'error' },
    ])
  })

  test('host 可以决定怎么渲染：拿到的就是数据', () => {
    const rendered: string[] = []
    const logger = createLogger({
      output: (entry) => rendered.push(`[${entry.code}] ${entry.message.toUpperCase()}`),
    })
    logger.info(7, 'hello')
    expect(rendered).toEqual(['[7] HELLO'])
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
    logger.info(1, 'skip me')
    logger.error(2, 'keep me')
    expect(kept).toHaveLength(1)
  })
})
