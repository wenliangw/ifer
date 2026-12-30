import type { ToolDefinition } from '@ifer-ai/llm'

/** A tool-capable object whose schemas and execution can be mounted in a runtime. */
export interface RuntimeToolset {
  /** Model-facing tool definitions. */
  definitions(): readonly ToolDefinition[]
  /** Executes one tool call; `argumentsText` is the raw JSON string from the model. */
  execute(name: string, argumentsText: string): Promise<unknown>
}

/** A flat tool registry assembled from one or more toolsets. */
export interface RuntimeToolRegistry {
  /** All tool definitions in registration order. */
  definitions(): readonly ToolDefinition[]
  /** Executes one tool call by its model-facing name. */
  execute(name: string, argumentsText: string): Promise<unknown>
}
