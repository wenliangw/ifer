/** Anthropic API version sent in the `anthropic-version` header. */
export const ANTHROPIC_VERSION = '2023-06-01'

/** Path appended to an OpenAI-compatible base URL. */
export const OPENAI_CHAT_PATH = '/chat/completions'

/** Version segment used when a Claude base URL does not include it. */
export const CLAUDE_VERSION_PREFIX = '/v1'

/** Path appended to a Claude base URL after the version segment. */
export const CLAUDE_MESSAGES_PATH = '/messages'

/** SSE data marker that ends an OpenAI-compatible stream. */
export const OPENAI_STREAM_DONE = '[DONE]'
