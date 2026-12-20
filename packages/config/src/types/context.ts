/** What every core method needs. Resolved once at construction, never re-derived. */
export interface CoreContext {
  /** Absolute path of the config file the methods operate on. */
  readonly file: string
}
