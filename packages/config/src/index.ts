/**
 * @ifer-ai/config — one YAML file behind an eight-method surface.
 *
 * `get` and `write` take dot paths, `check` validates syntax and shape, and the three path
 * methods report where the file lives. Failures are stable codes: wording and authorization
 * both belong to the host.
 */

export { CONFIG_CODE } from './constants/codes.ts'
export { createConfig } from './core/create.ts'
export type { ConfigCode } from './types/codes.ts'
export type { Config, ConfigResult, CreateConfigOptions } from './types/config.ts'
export type { ConfigIssue } from './types/issue.ts'
