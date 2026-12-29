/** The request protocol of one model profile. */
export type LLMProtocol = 'openai' | 'claude'

/** One model profile from the user-level `llm.models` mapping. */
export interface LLMModelConfig {
  /** Display name for a host UI; never used to call the API. */
  readonly displayName?: string
  /** Request protocol; defaults to `openai`. */
  readonly protocol?: LLMProtocol
  /**
   * Protocol base URL. The adapter appends the protocol endpoint: `/chat/completions` for
   * `openai` (include the version, e.g. `.../v1`), `/v1/messages` for `claude`.
   */
  readonly baseUrl: string
  /** Model id sent in the request body. */
  readonly model: string
  /** Credential: Bearer token for `openai`, `x-api-key` for `claude`. */
  readonly apiKey: string
  /** Optional human-readable description for a host UI. */
  readonly description?: string
  /** Context window in tokens; metadata for the caller, not used by the adapter. */
  readonly contextLength?: number
  /** Default `max_tokens`; required when protocol is `claude`. */
  readonly maxOutputTokens?: number
  /** Request timeout in milliseconds. */
  readonly timeoutMs?: number
}

/** The `llm` section of the user-level config: a model catalog and the active model id. */
export interface LLMConfig {
  /** Id of the model profile to use; must be a key of `models`. */
  readonly default: string
  /** Model profiles keyed by stable id. */
  readonly models: Readonly<Record<string, LLMModelConfig>>
}

/** Result of resolving the default model from untrusted config data. */
export type ModelResolution =
  | { readonly ok: true; readonly model: LLMModelConfig }
  | { readonly ok: false; readonly reason: string }
