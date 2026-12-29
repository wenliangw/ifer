/** @ifer-ai/llm — chat completion calls with streamed text and tool calls.
 *
 * Supports the OpenAI-compatible chat protocol and the Claude Messages protocol, selected
 * per model profile. The package stops at the model boundary: tools, memory, loop and
 * runtime assembly live in other packages.
 */

export { LLM_CODE } from './constants/codes.ts'
export { createLLM } from './core/create.ts'
export type { LLMChunk, LLMErrorChunk, LLMFinishReason, LLMUsage } from './types/chunk.ts'
export type { LLMCode } from './types/codes.ts'
export type { LLMConfig, LLMModelConfig, LLMModelInfo, LLMProtocol } from './types/config.ts'
export type { LLM, LLMModelManager } from './types/llm.ts'
export type { LLMMessage } from './types/message.ts'
export type { LLMRequest, LLMStreamOptions } from './types/request.ts'
export type { LLMResult } from './types/result.ts'
export type { ToolCall, ToolDefinition } from './types/tool.ts'
