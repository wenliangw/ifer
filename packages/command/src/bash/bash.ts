import { spawn } from 'node:child_process'
import { BASH_EXECUTABLE, BASH_TIMEOUT_MS } from '../constants/bash.ts'
import { COMMAND_CODE } from '../constants/codes.ts'
import type { CommandExecuteOptions } from '../types/command.ts'
import type { CommandResult } from '../types/result.ts'
import { messageOf } from '../utils/errors.ts'
import { successResult, toolFailure } from '../utils/result.ts'
import { elapsedMs } from '../utils/time.ts'

function bashContent(exitCode: number, stdout: string, stderr: string): string {
  const sections = [`exitCode: ${exitCode}`]
  if (stdout !== '') {
    sections.push(`stdout:\n${stdout}`)
  }
  if (stderr !== '') {
    sections.push(`stderr:\n${stderr}`)
  }
  return sections.join('\n')
}

/** Runs the `bash` command and resolves with its output and structured details. */
export function runBash(
  root: string,
  command: string,
  options: CommandExecuteOptions,
  startedAt: number,
): Promise<CommandResult> {
  return new Promise((resolve) => {
    const controller = new AbortController()
    const external = options.signal
    let timedOut = false
    let settled = false
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, BASH_TIMEOUT_MS)
    const onAbort = (): void => {
      controller.abort()
    }
    const finish = (result: CommandResult): void => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      if (external !== undefined) {
        external.removeEventListener('abort', onAbort)
      }
      resolve(result)
    }
    const failure = (
      code: (typeof COMMAND_CODE)[keyof typeof COMMAND_CODE],
      reason: string,
      exitCode?: number,
    ): CommandResult => {
      const details: {
        name: string
        durationMs: number
        command: string
        cwd: string
        stdout: string
        stderr: string
        exitCode?: number
      } = {
        name: 'bash',
        durationMs: elapsedMs(startedAt),
        command,
        cwd: root,
        stdout,
        stderr,
      }
      if (exitCode !== undefined) {
        details.exitCode = exitCode
      }
      return toolFailure(code, reason, details)
    }
    const aborted = (): boolean => {
      if (external?.aborted === true) {
        finish(failure(COMMAND_CODE.ABORTED, 'request was aborted'))
        return true
      }
      if (timedOut) {
        finish(failure(COMMAND_CODE.TIMEOUT, `command timed out after ${BASH_TIMEOUT_MS}ms`))
        return true
      }
      return false
    }
    if (external !== undefined) {
      if (external.aborted) {
        controller.abort()
      } else {
        external.addEventListener('abort', onAbort, { once: true })
      }
    }
    if (controller.signal.aborted) {
      finish(failure(COMMAND_CODE.ABORTED, 'request was aborted'))
      return
    }
    let child: ReturnType<typeof spawn>
    try {
      child = spawn(BASH_EXECUTABLE, ['-c', command], {
        cwd: root,
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
        signal: controller.signal,
      })
    } catch (error) {
      finish(failure(COMMAND_CODE.EXEC_FAILED, messageOf(error)))
      return
    }
    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string | Buffer) => {
      stdout += chunk.toString()
    })
    child.stderr?.on('data', (chunk: string | Buffer) => {
      stderr += chunk.toString()
    })
    child.on('error', (error) => {
      if (aborted()) {
        return
      }
      finish(failure(COMMAND_CODE.EXEC_FAILED, messageOf(error)))
    })
    child.on('close', (code, signal) => {
      if (aborted()) {
        return
      }
      if (code === null) {
        const reason =
          signal === null ? 'command did not exit normally' : `command terminated by signal ${signal}`
        finish(failure(COMMAND_CODE.EXEC_FAILED, reason))
        return
      }
      finish(
        successResult({
          content: bashContent(code, stdout, stderr),
          details: {
            name: 'bash',
            durationMs: elapsedMs(startedAt),
            command,
            cwd: root,
            exitCode: code,
            stdout,
            stderr,
          },
        }),
      )
    })
  })
}
