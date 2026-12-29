/** Result of collecting one text completion from a streaming model. */
export type ModelTextResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly reason: string }
