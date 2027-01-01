/** @ifer-ai/llm — chat completion calls with streamed text and tool calls.
 *
 * Supports the OpenAI-compatible chat protocol and the Claude Messages protocol, selected
 * per model profile. The package stops at the model boundary: tools, memory, loop and
 * runtime assembly live in other packages.
 */

export { LLM_CODE } from './constants/index.ts'
export { createConservativeTokenizer, createLLM } from './core/index.ts'
export type { LLMChunk, LLMErrorChunk, LLMFinishReason, LLMUsage } from './types/index.ts'
export type { LLMCode } from './types/index.ts'
export type { LLMConfig, LLMModelConfig, LLMModelInfo, LLMProtocol } from './types/index.ts'
export type { LLM, LLMModelManager } from './types/index.ts'
export type { LLMMessage } from './types/index.ts'
export type { LLMRequest, LLMStreamOptions } from './types/index.ts'
export type { LLMResult } from './types/index.ts'
export type { Tokenizer } from './types/index.ts'
export type { ToolCall, ToolDefinition } from './types/index.ts'
