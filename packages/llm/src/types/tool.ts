/**
 * A function tool offered to the model: its name, what it does, and the JSON Schema of its
 * arguments. The model never sees the implementation.
 */
export interface ToolDefinition {
  /** Function name; referenced by the model's tool calls. */
  readonly name: string
  /** What the tool does, for the model to read. */
  readonly description: string
  /** JSON Schema object describing the tool's arguments. */
  readonly parameters: Readonly<Record<string, unknown>>
}

/** One tool call requested by the model. */
export interface ToolCall {
  /** Provider-issued call id, echoed by the matching tool result message. */
  readonly id: string
  /** Name of the function the model wants to call. */
  readonly name: string
  /** JSON text exactly as the model produced it; the tool layer parses and validates it. */
  readonly arguments: string
}

/** Accumulated fields of one tool call while its streamed arguments are still arriving. */
export interface ToolCallDraft {
  id: string
  name: string
  arguments: string
}
