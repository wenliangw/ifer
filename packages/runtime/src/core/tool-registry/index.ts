import type { ToolDefinition } from '@ifer-ai/llm'
import type { RuntimeToolRegistry, RuntimeToolset } from '../../types/index.ts'

/** Builds a flat tool registry from toolsets; duplicate tool names are rejected. */
export function createToolRegistry(
  toolsets: readonly RuntimeToolset[] = [],
): RuntimeToolRegistry {
  const definitions: ToolDefinition[] = []
  const owners = new Map<string, RuntimeToolset>()
  for (const toolset of toolsets) {
    for (const definition of toolset.definitions()) {
      if (owners.has(definition.name)) {
        throw new Error(`duplicate tool: ${definition.name}`)
      }
      owners.set(definition.name, toolset)
      definitions.push(definition)
    }
  }
  return {
    definitions: () => definitions,
    execute: async (name, argumentsText) => {
      const owner = owners.get(name)
      if (owner === undefined) {
        throw new Error(`unknown tool: ${name}`)
      }
      return await owner.execute(name, argumentsText)
    },
  }
}
