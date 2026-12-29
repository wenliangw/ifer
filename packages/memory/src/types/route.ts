/** Input for deterministic, scope-aware routing into one roadmap node. */
export interface MemoryRouteInput {
  /** Scenario to route in; required so routing never leaves the current scope. */
  readonly scenario: string
  /** Optional folder prefix under the memory root, e.g. `scenarios/code/taste`. */
  readonly prefix?: string
  /** Node kind and optional tags used by the node-stage match. */
  readonly node: {
    readonly kind: string
    readonly tags?: readonly string[]
  }
}
