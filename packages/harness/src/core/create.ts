import type { LLMMessage } from '@ifer-ai/llm'
import type { Harness, HarnessOptions } from '../types/index.ts'

/** Creates a minimal agent orchestration layer over a runtime. */
export function createHarness(options: HarnessOptions): Harness {
  return {
    run: (input) => {
      const messages: LLMMessage[] = [
        { role: 'system', content: options.instructions },
        ...(input.history ?? []),
        { role: 'user', content: input.message },
      ]
      return options.runtime.run({
        messages,
        ...(options.toolsets !== undefined ? { toolsets: options.toolsets } : {}),
      })
    },
  }
}
