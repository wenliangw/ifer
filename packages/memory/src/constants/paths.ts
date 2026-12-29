/** Directory at the memory root that holds the scenario trees. */
export const MEMORY_SCENARIOS_DIRECTORY = 'scenarios'

/** File extension of a leaf record. */
export const MEMORY_RECORD_EXTENSION = '.md'

/** Slug syntax for scenario, kind, area folder and leaf names. */
export const MEMORY_SLUG = new RegExp('^[a-z0-9]+(?:-[a-z0-9]+)*$')
