import type { ConfigCode } from '../../codes/codes.ts'

/**
 * What a read produced. A missing file is a success with empty data, not a failure: not
 * being configured yet is the normal starting state.
 */
export type FileRead =
  | { readonly ok: true; readonly text: string; readonly data: Record<string, unknown> }
  | { readonly ok: false; readonly reason: ConfigCode; readonly detail: Readonly<Record<string, unknown>> }

/**
 * What a write produced. `changed: false` means the value was already there and the file
 * was left untouched; a failure always leaves the file exactly as it was.
 */
export type WriteOutcome =
  | { readonly ok: true; readonly changed: boolean }
  | { readonly ok: false; readonly reason: ConfigCode; readonly detail: Readonly<Record<string, unknown>> }
