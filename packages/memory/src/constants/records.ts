/** Lifecycle status of a leaf record. */
export const MEMORY_STATUSES = ['active', 'superseded', 'retired'] as const

/** Who authored a leaf record. */
export const MEMORY_AUTHORS = ['user', 'agent'] as const

/** How strongly a leaf should be enforced when routed into a node. */
export const MEMORY_ENFORCEMENTS = ['must', 'should', 'info'] as const
