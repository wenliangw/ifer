import { spawn } from 'node:child_process'
import { BASH_EXECUTABLE, BASH_TIMEOUT_MS } from '../../constants/bash.ts'
import { COMMAND_CODE } from '../../constants/codes.ts'
import type { CommandExecuteOptions } from '../../types/command.ts'
import type { CommandCode } from '../../types/codes.ts'
import type { CommandResult } from '../../types/result.ts'
import { messageOf } from '../../utils/errors.ts'
import { successResult, toolFailure } from '../../utils/result.ts'

/** Runs the `bash` command and returns the raw exit code, stdout and stderr. */
export function runBash(
  root: string,
  command: string,
  options: CommandExecuteOptions,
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
    const failure = (code: CommandCode, reason: string): CommandResult => {
      return toolFailure(code, reason, { stdout, stderr })
    }
    const stopped = (): boolean => {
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
      if (stopped()) {
        return
      }
      finish(failure(COMMAND_CODE.EXEC_FAILED, messageOf(error)))
    })
    child.on('close', (code, signal) => {
      if (stopped()) {
        return
      }
      if (code === null) {
        const reason =
          signal === null ? 'command did not exit normally' : `command terminated by signal ${signal}`
        finish(failure(COMMAND_CODE.EXEC_FAILED, reason))
        return
      }
      finish(successResult({ exitCode: code, stdout, stderr }))
    })
  })
}
