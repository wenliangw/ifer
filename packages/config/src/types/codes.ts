import type { CONFIG_CODE } from '../codes/codes.ts'

export type ConfigCode = (typeof CONFIG_CODE)[keyof typeof CONFIG_CODE]
