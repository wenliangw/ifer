import { recordOf } from '../utils/json.ts'
import type {
  LLMConfig,
  LLMModelConfig,
  LLMModelInfo,
  LLMProtocol,
  ModelResolution,
  ModelsResolution,
} from '../types/config.ts'

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isPositiveInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

function resolveModel(id: string, raw: Record<string, unknown>): ModelResolution {
  const baseUrl = raw['baseUrl']
  if (!isNonEmptyString(baseUrl)) {
    return { ok: false, reason: `llm.models.${id}.baseUrl must be a non-empty string` }
  }
  const modelId = raw['model']
  if (!isNonEmptyString(modelId)) {
    return { ok: false, reason: `llm.models.${id}.model must be a non-empty string` }
  }
  const apiKey = raw['apiKey']
  if (!isNonEmptyString(apiKey)) {
    return { ok: false, reason: `llm.models.${id}.apiKey must be a non-empty string` }
  }
  const displayName = raw['displayName']
  if (displayName !== undefined && typeof displayName !== 'string') {
    return { ok: false, reason: `llm.models.${id}.displayName must be a string` }
  }
  const description = raw['description']
  if (description !== undefined && typeof description !== 'string') {
    return { ok: false, reason: `llm.models.${id}.description must be a string` }
  }
  const contextLength = raw['contextLength']
  if (contextLength !== undefined && !isPositiveInteger(contextLength)) {
    return { ok: false, reason: `llm.models.${id}.contextLength must be a positive integer` }
  }
  const maxOutputTokens = raw['maxOutputTokens']
  if (maxOutputTokens !== undefined && !isPositiveInteger(maxOutputTokens)) {
    return { ok: false, reason: `llm.models.${id}.maxOutputTokens must be a positive integer` }
  }
  const timeoutMs = raw['timeoutMs']
  if (timeoutMs !== undefined && !isPositiveInteger(timeoutMs)) {
    return { ok: false, reason: `llm.models.${id}.timeoutMs must be a positive integer` }
  }
  const protocol = raw['protocol']
  if (protocol !== undefined && protocol !== 'openai' && protocol !== 'claude') {
    return {
      ok: false,
      reason: `llm.models.${id}.protocol must be "openai" or "claude"`,
    }
  }
  const resolvedProtocol: LLMProtocol = protocol === 'claude' ? 'claude' : 'openai'
  if (resolvedProtocol === 'claude' && maxOutputTokens === undefined) {
    return {
      ok: false,
      reason: `llm.models.${id}.maxOutputTokens is required for the claude protocol`,
    }
  }

  const model: LLMModelConfig = {
    protocol: resolvedProtocol,
    baseUrl,
    model: modelId,
    apiKey,
    ...(typeof displayName === 'string' ? { displayName } : {}),
    ...(typeof description === 'string' ? { description } : {}),
    ...(typeof contextLength === 'number' ? { contextLength } : {}),
    ...(typeof maxOutputTokens === 'number' ? { maxOutputTokens } : {}),
    ...(typeof timeoutMs === 'number' ? { timeoutMs } : {}),
  }
  return { ok: true, model }
}

/** Resolves and validates the model catalog from the `llm` config section. */
export function resolveModels(config: LLMConfig): ModelsResolution {
  const root = recordOf(config)
  if (root === undefined) {
    return { ok: false, reason: 'llm config must be a mapping' }
  }
  const defaultId = root['default']
  if (!isNonEmptyString(defaultId)) {
    return { ok: false, reason: 'llm.default must be a non-empty string' }
  }
  const rawModels = recordOf(root['models'])
  if (rawModels === undefined) {
    return { ok: false, reason: 'llm.models must be a mapping' }
  }
  if (!Object.hasOwn(rawModels, defaultId)) {
    return { ok: false, reason: `llm.models.${defaultId} is missing` }
  }
  const models = new Map<string, LLMModelConfig>()
  for (const [id, value] of Object.entries(rawModels)) {
    const raw = recordOf(value)
    if (raw === undefined) {
      return { ok: false, reason: `llm.models.${id} must be a mapping` }
    }
    const resolution = resolveModel(id, raw)
    if (!resolution.ok) {
      return resolution
    }
    models.set(id, resolution.model)
  }
  return { ok: true, defaultId, models }
}

/** Model metadata for selection; empty when the config did not resolve. */
export function modelInfosOf(resolution: ModelsResolution): readonly LLMModelInfo[] {
  if (!resolution.ok) {
    return []
  }
  const infos: LLMModelInfo[] = []
  for (const [id, model] of resolution.models) {
    const protocol: LLMProtocol = model.protocol ?? 'openai'
    const info: LLMModelInfo = {
      id,
      displayName: model.displayName ?? model.model,
      protocol,
      model: model.model,
      isDefault: id === resolution.defaultId,
      ...(model.description === undefined ? {} : { description: model.description }),
      ...(model.contextLength === undefined ? {} : { contextLength: model.contextLength }),
    }
    infos.push(info)
  }
  return infos
}
