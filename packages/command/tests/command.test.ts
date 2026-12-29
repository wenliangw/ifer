import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { COMMAND_CODE, createCommand } from '../src/index.ts'
import type { CommandData, CommandResult } from '../src/index.ts'

function workspace(): string {
  return mkdtempSync(join(tmpdir(), 'ifer-command-'))
}

function dataOf(result: CommandResult): CommandData {
  if (!result.success) {
    throw new Error(`expected success result, got ${result.code}`)
  }
  return result.data
}

describe('definitions', () => {
  test('exposes read_file, write_file and bash', () => {
    const command = createCommand({ root: workspace() })
    const definitions = command.definitions()
    expect(definitions.map((definition) => definition.name)).toEqual([
      'read_file',
      'write_file',
      'bash',
    ])
    for (const definition of definitions) {
      expect(definition.description.length).toBeGreaterThan(0)
      expect(definition.parameters).toMatchObject({ type: 'object' })
    }
  })

  test('requires an absolute existing directory as root', () => {
    expect(() => createCommand({ root: 'relative' })).toThrowError(TypeError)
    expect(() => createCommand({ root: join(workspace(), 'missing') })).toThrowError(TypeError)
  })
})

describe('file commands', () => {
  test('write_file writes files and read_file reads them back', async () => {
    const root = workspace()
    const command = createCommand({ root })

    const write = await command.execute(
      'write_file',
      JSON.stringify({ path: 'nested/hello.txt', content: 'hello' }),
    )
    expect(write).toMatchObject({
      success: true,
      code: COMMAND_CODE.SUCCESS,
      logType: 'info',
      data: {
        content: 'ok',
        details: { name: 'write_file', path: 'nested/hello.txt', bytes: 5 },
      },
    })
    expect(readFileSync(join(root, 'nested', 'hello.txt'), 'utf8')).toBe('hello')

    const read = await command.execute(
      'read_file',
      JSON.stringify({ path: 'nested/hello.txt' }),
    )
    expect(read).toMatchObject({
      success: true,
      data: {
        content: 'hello',
        details: { name: 'read_file', path: 'nested/hello.txt', bytes: 5 },
      },
    })
  })

  test('read_file reports missing files as expected tool data', async () => {
    const command = createCommand({ root: workspace() })
    const result = await command.execute('read_file', JSON.stringify({ path: 'missing.txt' }))

    expect(result).toMatchObject({ success: true, code: COMMAND_CODE.SUCCESS })
    const data = dataOf(result)
    expect(data.content).toContain(COMMAND_CODE.READ_FAILED)
    expect(data.details).toMatchObject({
      name: 'read_file',
      path: 'missing.txt',
      error: expect.any(String),
    })
  })

  test('rejects paths outside the workspace, including symlink escapes', async () => {
    const root = workspace()
    const outside = workspace()
    writeFileSync(join(outside, 'secret.txt'), 'secret')
    symlinkSync(outside, join(root, 'link'))
    const command = createCommand({ root })

    const absolute = await command.execute(
      'read_file',
      JSON.stringify({ path: join(outside, 'secret.txt') }),
    )
    expect(dataOf(absolute).content).toContain(COMMAND_CODE.PATH_OUTSIDE)

    const symlinked = await command.execute(
      'read_file',
      JSON.stringify({ path: 'link/secret.txt' }),
    )
    expect(dataOf(symlinked).content).toContain(COMMAND_CODE.PATH_OUTSIDE)

    const escapedWrite = await command.execute(
      'write_file',
      JSON.stringify({ path: '../escape.txt', content: 'x' }),
    )
    expect(dataOf(escapedWrite).content).toContain(COMMAND_CODE.PATH_OUTSIDE)
  })
})

describe('bash command', () => {
  test('returns exit code, stdout and stderr as expected data', async () => {
    const root = workspace()
    const command = createCommand({ root })
    const script = "printf 'hello'; printf 'oops' >&2; exit 3"
    const result = await command.execute('bash', JSON.stringify({ command: script }))

    expect(result).toMatchObject({ success: true, code: COMMAND_CODE.SUCCESS })
    const data = dataOf(result)
    expect(data.content).toContain('exitCode: 3')
    expect(data.content).toContain('hello')
    expect(data.content).toContain('oops')
    expect(data.details).toMatchObject({
      name: 'bash',
      command: script,
      exitCode: 3,
      stdout: 'hello',
      stderr: 'oops',
    })
  })

  test('reports an already aborted signal as expected tool data', async () => {
    const command = createCommand({ root: workspace() })
    const controller = new AbortController()
    controller.abort()
    const result = await command.execute(
      'bash',
      JSON.stringify({ command: 'echo never' }),
      { signal: controller.signal },
    )

    expect(result).toMatchObject({ success: true, code: COMMAND_CODE.SUCCESS })
    expect(dataOf(result).content).toContain(COMMAND_CODE.ABORTED)
  })
})

describe('argument errors', () => {
  test('returns unknown command and invalid arguments as expected tool data', async () => {
    const command = createCommand({ root: workspace() })

    const unknown = await command.execute('nope', '{}')
    expect(unknown.success).toBe(true)
    expect(dataOf(unknown).content).toContain(COMMAND_CODE.UNKNOWN)
    expect(dataOf(unknown).details).toMatchObject({
      name: 'nope',
      error: 'unknown command: nope',
    })

    const malformed = await command.execute('read_file', 'not json')
    expect(dataOf(malformed).content).toContain(COMMAND_CODE.INVALID_ARGUMENTS)

    const missing = await command.execute('read_file', '{}')
    expect(dataOf(missing).content).toContain(COMMAND_CODE.INVALID_ARGUMENTS)
  })
})
