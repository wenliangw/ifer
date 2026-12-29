import { recordOf } from '../utils/json.ts'
import type { LLMConfig, LLMModelConfig, LLMProtocol, ModelResolution } from '../types/config.ts'

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isPositiveInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

/** Resolves and validates the active model profile from the `llm` config section. */
export function resolveDefaultModel(config: LLMConfig): ModelResolution {
  const root = recordOf(config)
  if (root === undefined) {
    return { ok: false, reason: 'llm config must be a mapping' }
  }
  const defaultId = root['default']
  if (!isNonEmptyString(defaultId)) {
    return { ok: false, reason: 'llm.default must be a non-empty string' }
  }
  const models = recordOf(root['models'])
  if (models === undefined) {
    return { ok: false, reason: 'llm.models must be a mapping' }
  }
  if (!Object.hasOwn(models, defaultId)) {
    return { ok: false, reason: `llm.models.${defaultId} is missing` }
  }
  const raw = recordOf(models[defaultId])
  if (raw === undefined) {
    return { ok: false, reason: `llm.models.${defaultId} must be a mapping` }
  }
  const baseUrl = raw['baseUrl']
  if (!isNonEmptyString(baseUrl)) {
    return { ok: false, reason: `llm.models.${defaultId}.baseUrl must be a non-empty string` }
  }
  const modelId = raw['model']
  if (!isNonEmptyString(modelId)) {
    return { ok: false, reason: `llm.models.${defaultId}.model must be a non-empty string` }
  }
  const apiKey = raw['apiKey']
  if (!isNonEmptyString(apiKey)) {
    return { ok: false, reason: `llm.models.${defaultId}.apiKey must be a non-empty string` }
  }
  const displayName = raw['displayName']
  if (displayName !== undefined && typeof displayName !== 'string') {
    return { ok: false, reason: `llm.models.${defaultId}.displayName must be a string` }
  }
  const description = raw['description']
  if (description !== undefined && typeof description !== 'string') {
    return { ok: false, reason: `llm.models.${defaultId}.description must be a string` }
  }
  const contextLength = raw['contextLength']
  if (contextLength !== undefined && !isPositiveInteger(contextLength)) {
    return { ok: false, reason: `llm.models.${defaultId}.contextLength must be a positive integer` }
  }
  const maxOutputTokens = raw['maxOutputTokens']
  if (maxOutputTokens !== undefined && !isPositiveInteger(maxOutputTokens)) {
    return {
      ok: false,
      reason: `llm.models.${defaultId}.maxOutputTokens must be a positive integer`,
    }
  }
  const timeoutMs = raw['timeoutMs']
  if (timeoutMs !== undefined && !isPositiveInteger(timeoutMs)) {
    return { ok: false, reason: `llm.models.${defaultId}.timeoutMs must be a positive integer` }
  }
  const protocol = raw['protocol']
  if (protocol !== undefined && protocol !== 'openai' && protocol !== 'claude') {
    return {
      ok: false,
      reason: `llm.models.${defaultId}.protocol must be "openai" or "claude"`,
    }
  }
  const resolvedProtocol: LLMProtocol = protocol === 'claude' ? 'claude' : 'openai'
  if (resolvedProtocol === 'claude' && maxOutputTokens === undefined) {
    return {
      ok: false,
      reason: `llm.models.${defaultId}.maxOutputTokens is required for the claude protocol`,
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
