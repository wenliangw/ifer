import type { Config } from '@ifer-ai/config'
import { LLM_CODE } from '../constants/index.ts'
import { LLM_ACTIVE_KEY, LLM_CONFIG_SECTION } from '../constants/index.ts'
import { recordOf } from '../utils/index.ts'
import { buildFailureResult, buildSuccessResult } from '../utils/index.ts'
import type {
  LLMConfig,
  LLMModelConfig,
  LLMModelInfo,
  LLMProtocol,
  ModelResolution,
  ModelsResolution,
} from '../types/index.ts'
import type { LLMResult } from '../types/index.ts'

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

/** Resolves and validates the model catalog from a decoded `llm` config section. */
export function resolveModels(config: LLMConfig): ModelsResolution {
  const root = recordOf(config)
  if (root === undefined) {
    return { ok: false, reason: 'llm config must be a mapping' }
  }
  const activeId = root['active']
  if (!isNonEmptyString(activeId)) {
    return { ok: false, reason: 'llm.active must be a non-empty string' }
  }
  const rawModels = recordOf(root['models'])
  if (rawModels === undefined) {
    return { ok: false, reason: 'llm.models must be a mapping' }
  }
  if (!Object.hasOwn(rawModels, activeId)) {
    return { ok: false, reason: `llm.models.${activeId} is missing` }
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
  return { ok: true, activeId, models }
}

/** Reads the `llm` section through the injected config and resolves it. */
export function readModelCatalog(config: Config): ModelsResolution {
  const result = config.get<LLMConfig>(LLM_CONFIG_SECTION)
  if (!result.success) {
    return { ok: false, reason: result.reason ?? result.code }
  }
  return resolveModels(result.data)
}

function modelInfoOf(
  id: string,
  model: LLMModelConfig,
  activeId: string,
): LLMModelInfo {
  const protocol: LLMProtocol = model.protocol ?? 'openai'
  return {
    id,
    displayName: model.displayName ?? model.model,
    protocol,
    model: model.model,
    isActive: id === activeId,
    ...(model.description === undefined ? {} : { description: model.description }),
    ...(model.contextLength === undefined ? {} : { contextLength: model.contextLength }),
  }
}

/** Model metadata for selection; empty when the config did not resolve. */
export function modelInfosOf(resolution: ModelsResolution): readonly LLMModelInfo[] {
  if (!resolution.ok) {
    return []
  }
  const infos: LLMModelInfo[] = []
  for (const [id, model] of resolution.models) {
    infos.push(modelInfoOf(id, model, resolution.activeId))
  }
  return infos
}

/** The active model's metadata, or undefined when the catalog did not resolve. */
export function activeModelInfoOf(
  resolution: ModelsResolution,
): LLMModelInfo | undefined {
  if (!resolution.ok) {
    return undefined
  }
  const model = resolution.models.get(resolution.activeId)
  if (model === undefined) {
    return undefined
  }
  return modelInfoOf(resolution.activeId, model, resolution.activeId)
}

/** Switches the active model by writing `llm.active` through the injected config. */
export function setActiveModel(config: Config, modelId: string): LLMResult<LLMModelInfo> {
  const resolution = readModelCatalog(config)
  if (!resolution.ok) {
    return buildFailureResult<LLMModelInfo>(LLM_CODE.INVALID_CONFIG, resolution.reason)
  }
  const model = resolution.models.get(modelId)
  if (model === undefined) {
    return buildFailureResult<LLMModelInfo>(
      LLM_CODE.INVALID_REQUEST,
      `model ${modelId} is not configured`,
    )
  }
  const written = config.write(LLM_ACTIVE_KEY, modelId)
  if (!written.success) {
    return buildFailureResult<LLMModelInfo>(
      LLM_CODE.CONFIG_WRITE_FAILED,
      written.reason ?? written.code,
    )
  }
  return buildSuccessResult(modelInfoOf(modelId, model, modelId))
}
