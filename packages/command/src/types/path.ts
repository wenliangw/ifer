/** Result of resolving a path under the workspace root. */
export type SafePathResult =
  | { readonly ok: true; readonly path: string }
  | { readonly ok: false; readonly outside: boolean; readonly reason: string }
