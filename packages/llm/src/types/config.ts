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
  /** Id of the currently active model; must be a key of `models`. */
  readonly active: string
  /** Model profiles keyed by stable id. */
  readonly models: Readonly<Record<string, LLMModelConfig>>
}

/** A configured model exposed for selection; credentials and base URLs are omitted. */
export interface LLMModelInfo {
  /** Stable model id: the key in `llm.models`. */
  readonly id: string
  /** Display name; falls back to the API model id when `displayName` is absent. */
  readonly displayName: string
  /** Optional human-readable description. */
  readonly description?: string
  /** Context window in tokens, when configured. */
  readonly contextLength?: number
  /** Request protocol used by this model. */
  readonly protocol: LLMProtocol
  /** API model id sent in requests. */
  readonly model: string
  /** Whether this profile is the `llm.active` model. */
  readonly isActive: boolean
}

/** Result of resolving and validating one model profile. */
export type ModelResolution =
  | { readonly ok: true; readonly model: LLMModelConfig }
  | { readonly ok: false; readonly reason: string }

/** Result of resolving and validating the whole model catalog. */
export type ModelsResolution =
  | {
      readonly ok: true
      readonly activeId: string
      readonly models: ReadonlyMap<string, LLMModelConfig>
    }
  | { readonly ok: false; readonly reason: string }
