import type { CONFIG_CODE } from '../constants/index.ts'

export type ConfigCode = (typeof CONFIG_CODE)[keyof typeof CONFIG_CODE]
