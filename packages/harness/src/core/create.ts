import { randomUUID } from 'node:crypto'
import { createContext } from '@ifer-ai/context'
import { RUNTIME_CODE } from '@ifer-ai/runtime'
import type {
  RuntimeCode,
  RuntimeOutcome,
  RuntimeResult,
} from '@ifer-ai/runtime'
import type { Harness, HarnessOptions } from '../types/index.ts'
import { curateHarnessMemory, routeHarnessMemory } from './memory/index.ts'

function failureResult(
  code: RuntimeCode,
  reason: string,
): RuntimeResult<RuntimeOutcome> {
  return { success: false, data: null, code, logType: 'error', reason }
}

function sessionErrorOf(result: { readonly code: string; readonly reason?: string }): string {
  return `${result.code}: ${result.reason ?? ''}`
}

/** Creates a minimal agent orchestration layer over a runtime. */
export function createHarness(options: HarnessOptions): Harness {
  const context = createContext()
  return {
    run: async (input) => {
      const session = options.session
      if (session !== undefined) {
        if (input.history !== undefined) {
          return failureResult(
            RUNTIME_CODE.INVALID_INPUT,
            'history cannot be combined with a session',
          )
        }
        const turnId = `turn_${randomUUID()}`
        const started = await session.append({
          type: 'turn/started',
          data: {
            turnId,
            message: { role: 'user', content: input.message },
          },
        })
        if (!started.success) {
          return failureResult(RUNTIME_CODE.SESSION_FAILED, sessionErrorOf(started))
        }
        const messages = context.assemble({
          instructions: options.instructions,
          messages: session.messages(),
        }).messages
        const result = await options.runtime.run({
          messages,
          ...(options.toolsets !== undefined ? { toolsets: options.toolsets } : {}),
          session,
          turnId,
        })
        if (!result.success) {
          const failed = await session.append({
            type: 'turn/failed',
            data: {
              turnId,
              code: result.code,
              ...(result.reason !== undefined ? { reason: result.reason } : {}),
            },
          })
          if (!failed.success) {
            return failureResult(RUNTIME_CODE.SESSION_FAILED, sessionErrorOf(failed))
          }
          return result
        }
        const completed = await session.append({
          type: 'turn/completed',
          data: { turnId },
        })
        if (!completed.success) {
          return failureResult(RUNTIME_CODE.SESSION_FAILED, sessionErrorOf(completed))
        }
        return result
      }
      const messages = context.assemble({
        instructions: options.instructions,
        messages: [
          ...(input.history ?? []),
          { role: 'user', content: input.message },
        ],
      }).messages
      return options.runtime.run({
        messages,
        ...(options.toolsets !== undefined ? { toolsets: options.toolsets } : {}),
      })
    },
    curateMemory: (input) => curateHarnessMemory(options.memory, input),
    routeMemory: (input) => routeHarnessMemory(options.memory, input),
  }
}
