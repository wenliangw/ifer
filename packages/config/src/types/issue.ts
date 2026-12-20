import type { ConfigCode } from '../codes/codes.ts'

/** One problem found by `check`. `detail` carries data a host may show; the code says what it is. */
export interface ConfigIssue {
  /** Which check failed. */
  readonly code: ConfigCode
  /**
   * Evidence for the failure, already flattened to plain values.
   *
   * Carries the file path and a short cause for parse and read failures; empty for codes
   * that need no evidence.
   */
  readonly detail: Readonly<Record<string, unknown>>
}
