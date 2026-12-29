import {
  MEMORY_CODE,
  MEMORY_READ_TOOL_NAMES,
  MEMORY_TOOL_DEFINITIONS,
  MEMORY_TOOL_NAMES,
} from '../../constants/index.ts'
import type {
  MemorySearchOptions,
  MemoryToolResult,
  MemoryToolset,
  MemoryToolsetOptions,
} from '../../types/index.ts'
import { buildFailureResult, messageOf } from '../../utils/index.ts'
import { resolveMemoryScopePrefix } from '../scope.ts'
import {
  parseLsArguments,
  parseReadArguments,
  parseSearchArguments,
  parseSplitArguments,
  parseUpdateArguments,
  parseWriteArguments,
} from './validate.ts'

function isWithinScope(path: string, scope: string, allowScopeRoot: boolean): boolean {
  if (allowScopeRoot && path === scope) {
    return true
  }
  return path.startsWith(`${scope}/`)
}

function assertWithinScope(path: string, scope: string, allowScopeRoot: boolean): void {
  if (!isWithinScope(path, scope, allowScopeRoot)) {
    throw new Error(`path is outside the memory tool scope: ${path}`)
  }
}

/** Creates scope-bound memory tools, read-only unless write tools are allowed. */
export function createMemoryToolset(options: MemoryToolsetOptions): MemoryToolset {
  const scope = resolveMemoryScopePrefix(options.scenario, options.prefix)
  if (scope === undefined) {
    throw new Error('invalid memory tool scope')
  }
  const allowWrite = options.allowWrite === true
  const source = options.source
  if (allowWrite && source === undefined) {
    throw new Error('source is required when write tools are enabled')
  }
  const allowedNames = new Set<string>(
    allowWrite ? MEMORY_TOOL_NAMES : MEMORY_READ_TOOL_NAMES,
  )
  const definitions = MEMORY_TOOL_DEFINITIONS.filter((definition) =>
    allowedNames.has(definition.name),
  )
  return {
    definitions: () => definitions,
    execute: async (name, argumentsText): Promise<MemoryToolResult> => {
      if (!allowedNames.has(name)) {
        return buildFailureResult(
          MEMORY_CODE.INVALID_INPUT,
          `memory tool is not available: ${name}`,
        )
      }
      try {
        switch (name) {
          case 'memory_ls': {
            const args = parseLsArguments(argumentsText)
            const path = args.path ?? scope
            assertWithinScope(path, scope, true)
            return await options.memory.ls(path)
          }
          case 'memory_read': {
            const args = parseReadArguments(argumentsText)
            assertWithinScope(args.path, scope, false)
            return await options.memory.read(args.path)
          }
          case 'memory_search': {
            const args = parseSearchArguments(argumentsText)
            const searchOptions: MemorySearchOptions = {
              scenario: options.scenario,
              ...(options.prefix !== undefined ? { prefix: options.prefix } : {}),
              ...(args.kinds !== undefined ? { kinds: args.kinds } : {}),
              ...(args.statuses !== undefined ? { statuses: args.statuses } : {}),
              ...(args.caseSensitive !== undefined
                ? { caseSensitive: args.caseSensitive }
                : {}),
              ...(args.limit !== undefined ? { limit: args.limit } : {}),
            }
            return await options.memory.search(args.query, searchOptions)
          }
          case 'memory_write': {
            const args = parseWriteArguments(argumentsText)
            assertWithinScope(args.path, scope, false)
            if (source === undefined) {
              return buildFailureResult(
                MEMORY_CODE.INVALID_INPUT,
                'source is required for memory_write',
              )
            }
            return await options.memory.write(args.path, { ...args.input, source })
          }
          case 'memory_update': {
            const args = parseUpdateArguments(argumentsText)
            assertWithinScope(args.path, scope, false)
            return await options.memory.update(args.path, args.patch, {
              expectedFingerprint: args.expectedFingerprint,
            })
          }
          case 'memory_split': {
            const args = parseSplitArguments(argumentsText)
            assertWithinScope(args.path, scope, false)
            return await options.memory.split(args.path, args.children, {
              expectedFingerprint: args.expectedFingerprint,
            })
          }
          default:
            return buildFailureResult(
              MEMORY_CODE.INVALID_INPUT,
              `unknown memory tool: ${name}`,
            )
        }
      } catch (error) {
        return buildFailureResult(MEMORY_CODE.INVALID_INPUT, messageOf(error))
      }
    },
  }
}
