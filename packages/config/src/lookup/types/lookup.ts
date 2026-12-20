import type { ConfigCode } from '../../codes/codes.ts'

/** The result of walking a dot path: the value behind it, or why the walk stopped. */
export type Lookup =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly reason: ConfigCode }
