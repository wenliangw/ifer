/**
 * @ifer-ai/config — one YAML file behind an eight-method surface.
 *
 * `get` and `write` take dot paths, `check` validates syntax and shape, and the five path
 * methods report where the file lives. Failures are stable codes: wording and authorization
 * both belong to the host.
 */

export { CONFIG_CODE } from './constants/index.ts'
export { createConfig } from './core/index.ts'
export type { ConfigCode } from './types/index.ts'
export type { Config, ConfigResult, CreateConfigOptions } from './types/index.ts'
export type { ConfigIssue } from './types/index.ts'
