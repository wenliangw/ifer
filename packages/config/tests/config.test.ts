import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { CONFIG_CODE, createConfig } from '../src/index.ts'

function workspace(text = ''): string {
  const root = mkdtempSync(join(tmpdir(), 'ifer-config-'))
  const file = join(root, '.ifer', 'config.yaml')
  mkdirSync(dirname(file), { recursive: true })
  if (text !== '') {
    writeFileSync(file, text)
  }
  return file
}

function success<T>(data: T) {
  return { success: true, data, code: CONFIG_CODE.SUCCESS, logType: 'info' }
}

function failure(code: string) {
  return { success: false, data: null, code, logType: 'error' }
}

describe('get', () => {
  test('取整节', () => {
    const file = workspace(['llm:', '  model: deepseek-chat', '  timeoutMs: 30000'].join('\n'))
    const config = createConfig({ file })
    expect(config.get<Record<string, unknown>>('llm')).toEqual(
      success({ model: 'deepseek-chat', timeoutMs: 30000 }),
    )
  })

  test('取深层叶子', () => {
    const file = workspace(['llm:', '  model: deepseek-chat'].join('\n'))
    const config = createConfig({ file })
    expect(config.get<string>('llm.model')).toEqual(success('deepseek-chat'))
  })

  test('空 key / 空段 → CONFIG_INVALID_PATH', () => {
    const file = workspace(['a:', '  b: 1'].join('\n'))
    const config = createConfig({ file })
    expect(config.get('')).toEqual(failure(CONFIG_CODE.INVALID_PATH))
    expect(config.get('a..b')).toEqual(failure(CONFIG_CODE.INVALID_PATH))
    expect(config.get('a.')).toEqual(failure(CONFIG_CODE.INVALID_PATH))
  })

  test('键不存在 → CONFIG_NOT_FOUND', () => {
    const file = workspace(['llm:', '  model: x'].join('\n'))
    const config = createConfig({ file })
    expect(config.get('llm.nope')).toEqual(failure(CONFIG_CODE.NOT_FOUND))
  })

  test('中间不是映射 → CONFIG_NOT_A_MAPPING', () => {
    const file = workspace(['llm: 3'].join('\n'))
    const config = createConfig({ file })
    expect(config.get('llm.model')).toEqual(failure(CONFIG_CODE.NOT_A_MAPPING))
  })

  test('文件不存在 → 空映射，取键仍是 NOT_FOUND', () => {
    const config = createConfig({ file: join(workspace(), 'nope.yaml') })
    expect(config.get('llm')).toEqual(failure(CONFIG_CODE.NOT_FOUND))
  })

  test('文件坏 → CONFIG_PARSE_FAILED', () => {
    const config = createConfig({ file: workspace('llm: [oops\n') })
    expect(config.get('llm')).toMatchObject(failure(CONFIG_CODE.PARSE_FAILED))
  })

  test('顶层是数组 → CONFIG_TOP_LEVEL_NOT_MAPPING', () => {
    const config = createConfig({ file: workspace('- a\n- b\n') })
    expect(config.get('a')).toMatchObject(failure(CONFIG_CODE.TOP_LEVEL_NOT_MAPPING))
  })

  test('数组不是映射，下标路径 → CONFIG_NOT_A_MAPPING', () => {
    const file = workspace(['tools:', '  - name: fs', '  - name: bash'].join('\n'))
    const config = createConfig({ file })
    expect(config.get('tools.1.name')).toEqual(failure(CONFIG_CODE.NOT_A_MAPPING))
  })
})

describe('write', () => {
  test('写入新键，文件被创建', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.write('llm.model', 'deepseek-chat')).toEqual(success('deepseek-chat'))
    expect(readFileSync(file, 'utf8')).toContain('model: deepseek-chat')
  })

  test('写后能读回', () => {
    const file = workspace()
    const config = createConfig({ file })
    config.write('llm.timeoutMs', 5000)
    expect(config.get<number>('llm.timeoutMs')).toEqual(success(5000))
  })

  test('注释与顺序保留', () => {
    const file = workspace(['# 我的手写注释', 'llm:', '  model: old'].join('\n'))
    const config = createConfig({ file })
    expect(config.write('llm.model', 'new').success).toBe(true)
    const text = readFileSync(file, 'utf8')
    expect(text).toContain('# 我的手写注释')
    expect(text).toContain('new')
  })

  test('写同值不改变文件内容', () => {
    const file = workspace(['llm:', '  model: same'].join('\n'))
    const config = createConfig({ file })
    const before = readFileSync(file, 'utf8')
    config.write('llm.model', 'same')
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('文件坏 → 拒绝写入，文件不动', () => {
    const file = workspace('llm: [oops\n')
    const before = readFileSync(file, 'utf8')
    const config = createConfig({ file })
    expect(config.write('llm.model', 'x')).toMatchObject(failure(CONFIG_CODE.PARSE_FAILED))
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('写入路径中途不是映射 → CONFIG_NOT_A_MAPPING，文件不动', () => {
    const file = workspace(['llm: 3'].join('\n'))
    const before = readFileSync(file, 'utf8')
    const config = createConfig({ file })
    expect(config.write('llm.model', 'x')).toEqual(failure(CONFIG_CODE.NOT_A_MAPPING))
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('空 key / 空段 → CONFIG_INVALID_PATH，文件不动', () => {
    const file = workspace(['a:', '  b: 1'].join('\n'))
    const before = readFileSync(file, 'utf8')
    const config = createConfig({ file })
    expect(config.write('', 'x')).toEqual(failure(CONFIG_CODE.INVALID_PATH))
    expect(config.write('a..b', 'x')).toEqual(failure(CONFIG_CODE.INVALID_PATH))
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('写入 undefined → CONFIG_INVALID_VALUE，文件不动', () => {
    const file = workspace(['a: 1'].join('\n'))
    const before = readFileSync(file, 'utf8')
    const config = createConfig({ file })
    expect(config.write('a', undefined)).toEqual(failure(CONFIG_CODE.INVALID_VALUE))
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('不留 .tmp 残留', () => {
    const file = workspace()
    const config = createConfig({ file })
    config.write('a.b', 1)
    expect(() => readFileSync(`${file}.${process.pid}.`)).toThrow()
  })
})

describe('check', () => {
  test('语法正确 → 无问题', () => {
    const file = workspace(['llm:', '  model: x'].join('\n'))
    expect(createConfig({ file }).check()).toEqual([])
  })

  test('文件不存在 → 无问题', () => {
    expect(createConfig({ file: join(workspace(), 'none.yaml') }).check()).toEqual([])
  })

  test('坏 YAML → 一条 PARSE_FAILED，detail 带文件与原因', () => {
    const file = workspace('llm: [oops\n')
    const issues = createConfig({ file }).check()
    expect(issues).toHaveLength(1)
    expect(issues[0]?.code).toBe(CONFIG_CODE.PARSE_FAILED)
    expect(issues[0]?.detail['file']).toBe(file)
  })

  test('顶层不是映射 → 一条 TOP_LEVEL_NOT_MAPPING', () => {
    const file = workspace('- a\n')
    expect(createConfig({ file }).check()[0]?.code).toBe(CONFIG_CODE.TOP_LEVEL_NOT_MAPPING)
  })

  test('write 不会自动触发 check', () => {
    const file = workspace()
    const config = createConfig({ file })
    config.write('any.nested.value', 'not-a-schema')
    expect(config.check()).toEqual([])
  })
})

describe('paths', () => {
  test('getAbsolutePath 给出绝对路径', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getAbsolutePath()).toBe(file)
    expect(config.getAbsolutePath().startsWith('/')).toBe(true)
  })

  test('getAbsoluteRoot 是配置文件所在目录的绝对路径', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getAbsoluteRoot()).toBe(dirname(file))
    expect(join(config.getAbsoluteRoot(), basename(config.getAbsolutePath()))).toBe(
      config.getAbsolutePath(),
    )
  })

  test('getPathRelativeTo 按显式绝对 base 计算相对路径', () => {
    const file = workspace()
    const config = createConfig({ file })
    const base = dirname(dirname(file))
    expect(config.getPathRelativeTo(base)).toBe(join('.ifer', 'config.yaml'))
    expect(config.getPathRelativeTo(join(base, 'nested'))).toBe(
      join('..', '.ifer', 'config.yaml'),
    )
  })

  test('getPathRelativeTo 拒绝相对 base', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(() => config.getPathRelativeTo('.')).toThrowError(TypeError)
  })

  test('getRootName 给出配置目录名', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getRootName()).toBe('.ifer')
  })

  test('getRootName 与 getDisplayPath 拼得起来', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getDisplayPath()).toBe(join(config.getRootName(), 'config.yaml'))
  })

  test('getDisplayPath 从 .ifer 开始，不带前导路径', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getDisplayPath()).toBe(join('.ifer', 'config.yaml'))
  })

  test('默认路径同样只显示 .ifer/config.yaml', () => {
    const config = createConfig()
    expect(config.getAbsolutePath().startsWith('/')).toBe(true)
    expect(config.getDisplayPath()).toBe(join('.ifer', 'config.yaml'))
  })

  test('工作目录在配置所在目录之下时也不出现 ../', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getDisplayPath()).not.toContain('..')
  })

  test('file 开头的 ~ 展开到家目录', () => {
    const config = createConfig({ file: '~/.ifer/config.yaml' })
    expect(config.getAbsolutePath()).toBe(join(homedir(), '.ifer', 'config.yaml'))
    expect(config.getDisplayPath()).toBe(join('.ifer', 'config.yaml'))
  })

  test('其他相对路径在构造时按 cwd 解析成绝对路径', () => {
    const config = createConfig({ file: '.ifer/config.yaml' })
    expect(config.getAbsolutePath()).toBe(resolve('.ifer', 'config.yaml'))
    expect(config.getDisplayPath()).toBe(join('.ifer', 'config.yaml'))
  })

  test('非 .ifer 深层路径只保留最后两段', () => {
    const config = createConfig({ file: '/tmp/a/b/c/config.yaml' })
    expect(config.getRootName()).toBe('c')
    expect(config.getDisplayPath()).toBe(join('c', 'config.yaml'))
  })
})

describe('public surface', () => {
  test('入口只导出工厂、码表与类型', async () => {
    const module = (await import('../src/index.ts')) as Record<string, unknown>
    expect(Object.keys(module).sort()).toEqual(['CONFIG_CODE', 'createConfig'])
  })

  test('实例上的六个方法齐全', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(Object.keys(config).sort()).toEqual([
      'check',
      'get',
      'getAbsolutePath',
      'getAbsoluteRoot',
      'getDisplayPath',
      'getPathRelativeTo',
      'getRootName',
      'write',
    ])
  })
})
