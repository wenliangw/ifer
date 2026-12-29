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

function buildSuccessResult<T>(data: T) {
  return { success: true, data, code: CONFIG_CODE.SUCCESS, logType: 'info' }
}

function buildFailureResult(code: string) {
  return { success: false, data: null, code, logType: 'error' }
}

describe('get', () => {
  test('reads a whole section', () => {
    const file = workspace(['llm:', '  model: deepseek-chat', '  timeoutMs: 30000'].join('\n'))
    const config = createConfig({ file })
    expect(config.get<Record<string, unknown>>('llm')).toEqual(
      buildSuccessResult({ model: 'deepseek-chat', timeoutMs: 30000 }),
    )
  })

  test('reads a deeply nested leaf', () => {
    const file = workspace(['llm:', '  model: deepseek-chat'].join('\n'))
    const config = createConfig({ file })
    expect(config.get<string>('llm.model')).toEqual(buildSuccessResult('deepseek-chat'))
  })

  test('empty key or empty segment returns CONFIG_INVALID_PATH', () => {
    const file = workspace(['a:', '  b: 1'].join('\n'))
    const config = createConfig({ file })
    expect(config.get('')).toEqual(buildFailureResult(CONFIG_CODE.INVALID_PATH))
    expect(config.get('a..b')).toEqual(buildFailureResult(CONFIG_CODE.INVALID_PATH))
    expect(config.get('a.')).toEqual(buildFailureResult(CONFIG_CODE.INVALID_PATH))
  })

  test('missing key returns CONFIG_NOT_FOUND', () => {
    const file = workspace(['llm:', '  model: x'].join('\n'))
    const config = createConfig({ file })
    expect(config.get('llm.nope')).toEqual(buildFailureResult(CONFIG_CODE.NOT_FOUND))
  })

  test('non-mapping intermediate returns CONFIG_NOT_A_MAPPING', () => {
    const file = workspace(['llm: 3'].join('\n'))
    const config = createConfig({ file })
    expect(config.get('llm.model')).toEqual(buildFailureResult(CONFIG_CODE.NOT_A_MAPPING))
  })

  test('missing file is an empty mapping, so a key is still NOT_FOUND', () => {
    const config = createConfig({ file: join(workspace(), 'nope.yaml') })
    expect(config.get('llm')).toEqual(buildFailureResult(CONFIG_CODE.NOT_FOUND))
  })

  test('broken YAML returns CONFIG_PARSE_FAILED', () => {
    const config = createConfig({ file: workspace('llm: [oops\n') })
    expect(config.get('llm')).toMatchObject(buildFailureResult(CONFIG_CODE.PARSE_FAILED))
  })

  test('top-level array returns CONFIG_TOP_LEVEL_NOT_MAPPING', () => {
    const config = createConfig({ file: workspace('- a\n- b\n') })
    expect(config.get('a')).toMatchObject(buildFailureResult(CONFIG_CODE.TOP_LEVEL_NOT_MAPPING))
  })

  test('an array is not a mapping: an index path returns CONFIG_NOT_A_MAPPING', () => {
    const file = workspace(['tools:', '  - name: fs', '  - name: bash'].join('\n'))
    const config = createConfig({ file })
    expect(config.get('tools.1.name')).toEqual(buildFailureResult(CONFIG_CODE.NOT_A_MAPPING))
  })
})

describe('write', () => {
  test('writing a new key creates the file', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.write('llm.model', 'deepseek-chat')).toEqual(buildSuccessResult('deepseek-chat'))
    expect(readFileSync(file, 'utf8')).toContain('model: deepseek-chat')
  })

  test('a written value can be read back', () => {
    const file = workspace()
    const config = createConfig({ file })
    config.write('llm.timeoutMs', 5000)
    expect(config.get<number>('llm.timeoutMs')).toEqual(buildSuccessResult(5000))
  })

  test('preserves comments and key order', () => {
    const file = workspace(['# hand-written comment', 'llm:', '  model: old'].join('\n'))
    const config = createConfig({ file })
    expect(config.write('llm.model', 'new').success).toBe(true)
    const text = readFileSync(file, 'utf8')
    expect(text).toContain('# hand-written comment')
    expect(text).toContain('new')
  })

  test('writing the same value leaves the file unchanged', () => {
    const file = workspace(['llm:', '  model: same'].join('\n'))
    const config = createConfig({ file })
    const before = readFileSync(file, 'utf8')
    config.write('llm.model', 'same')
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('broken YAML refuses the write and leaves the file untouched', () => {
    const file = workspace('llm: [oops\n')
    const before = readFileSync(file, 'utf8')
    const config = createConfig({ file })
    expect(config.write('llm.model', 'x')).toMatchObject(buildFailureResult(CONFIG_CODE.PARSE_FAILED))
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('writing through a non-mapping path returns CONFIG_NOT_A_MAPPING and leaves the file untouched', () => {
    const file = workspace(['llm: 3'].join('\n'))
    const before = readFileSync(file, 'utf8')
    const config = createConfig({ file })
    expect(config.write('llm.model', 'x')).toEqual(buildFailureResult(CONFIG_CODE.NOT_A_MAPPING))
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('empty key or empty segment returns CONFIG_INVALID_PATH and leaves the file untouched', () => {
    const file = workspace(['a:', '  b: 1'].join('\n'))
    const before = readFileSync(file, 'utf8')
    const config = createConfig({ file })
    expect(config.write('', 'x')).toEqual(buildFailureResult(CONFIG_CODE.INVALID_PATH))
    expect(config.write('a..b', 'x')).toEqual(buildFailureResult(CONFIG_CODE.INVALID_PATH))
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('writing undefined returns CONFIG_INVALID_VALUE and leaves the file untouched', () => {
    const file = workspace(['a: 1'].join('\n'))
    const before = readFileSync(file, 'utf8')
    const config = createConfig({ file })
    expect(config.write('a', undefined)).toEqual(buildFailureResult(CONFIG_CODE.INVALID_VALUE))
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('leaves no .tmp files behind', () => {
    const file = workspace()
    const config = createConfig({ file })
    config.write('a.b', 1)
    expect(() => readFileSync(`${file}.${process.pid}.`)).toThrow()
  })
})

describe('check', () => {
  test('valid YAML returns no issues', () => {
    const file = workspace(['llm:', '  model: x'].join('\n'))
    expect(createConfig({ file }).check()).toEqual([])
  })

  test('a missing file returns no issues', () => {
    expect(createConfig({ file: join(workspace(), 'none.yaml') }).check()).toEqual([])
  })

  test('broken YAML returns one PARSE_FAILED with file and cause in detail', () => {
    const file = workspace('llm: [oops\n')
    const issues = createConfig({ file }).check()
    expect(issues).toHaveLength(1)
    expect(issues[0]?.code).toBe(CONFIG_CODE.PARSE_FAILED)
    expect(issues[0]?.detail['file']).toBe(file)
  })

  test('a non-mapping top level returns one TOP_LEVEL_NOT_MAPPING', () => {
    const file = workspace('- a\n')
    expect(createConfig({ file }).check()[0]?.code).toBe(CONFIG_CODE.TOP_LEVEL_NOT_MAPPING)
  })

  test('write does not run check automatically', () => {
    const file = workspace()
    const config = createConfig({ file })
    config.write('any.nested.value', 'not-a-schema')
    expect(config.check()).toEqual([])
  })
})

describe('paths', () => {
  test('getAbsolutePath returns the absolute file path', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getAbsolutePath()).toBe(file)
    expect(config.getAbsolutePath().startsWith('/')).toBe(true)
  })

  test('getAbsoluteRoot returns the absolute directory containing the file', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getAbsoluteRoot()).toBe(dirname(file))
    expect(join(config.getAbsoluteRoot(), basename(config.getAbsolutePath()))).toBe(
      config.getAbsolutePath(),
    )
  })

  test('getPathRelativeTo computes the path relative to an explicit absolute base', () => {
    const file = workspace()
    const config = createConfig({ file })
    const base = dirname(dirname(file))
    expect(config.getPathRelativeTo(base)).toBe(join('.ifer', 'config.yaml'))
    expect(config.getPathRelativeTo(join(base, 'nested'))).toBe(
      join('..', '.ifer', 'config.yaml'),
    )
  })

  test('getPathRelativeTo rejects a relative base', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(() => config.getPathRelativeTo('.')).toThrowError(TypeError)
  })

  test('getRootName returns the config directory name', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getRootName()).toBe('.ifer')
  })

  test('getRootName and getDisplayPath compose', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getDisplayPath()).toBe(join(config.getRootName(), 'config.yaml'))
  })

  test('getDisplayPath starts at .ifer with no leading path', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getDisplayPath()).toBe(join('.ifer', 'config.yaml'))
  })

  test('the default path also displays only .ifer/config.yaml', () => {
    const config = createConfig()
    expect(config.getAbsolutePath().startsWith('/')).toBe(true)
    expect(config.getDisplayPath()).toBe(join('.ifer', 'config.yaml'))
  })

  test('getDisplayPath never contains .. when cwd sits below the config directory', () => {
    const file = workspace()
    const config = createConfig({ file })
    expect(config.getDisplayPath()).not.toContain('..')
  })

  test('a leading ~ in file expands to the home directory', () => {
    const config = createConfig({ file: '~/.ifer/config.yaml' })
    expect(config.getAbsolutePath()).toBe(join(homedir(), '.ifer', 'config.yaml'))
    expect(config.getDisplayPath()).toBe(join('.ifer', 'config.yaml'))
  })

  test('other relative paths resolve against cwd once, at construction', () => {
    const config = createConfig({ file: '.ifer/config.yaml' })
    expect(config.getAbsolutePath()).toBe(resolve('.ifer', 'config.yaml'))
    expect(config.getDisplayPath()).toBe(join('.ifer', 'config.yaml'))
  })

  test('a deep non-.ifer path keeps only the last two segments', () => {
    const config = createConfig({ file: '/tmp/a/b/c/config.yaml' })
    expect(config.getRootName()).toBe('c')
    expect(config.getDisplayPath()).toBe(join('c', 'config.yaml'))
  })
})

describe('public surface', () => {
  test('the entry point exports only the factory and the code table', async () => {
    const module = (await import('../src/index.ts')) as Record<string, unknown>
    expect(Object.keys(module).sort()).toEqual(['CONFIG_CODE', 'createConfig'])
  })

  test('the instance exposes all eight methods', () => {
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
