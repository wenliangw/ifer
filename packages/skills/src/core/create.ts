import type { Skills } from '../types/index.ts'
import { listSkills } from './list/index.ts'
import { readSkill } from './read/index.ts'

/** Creates a read-only view over the registered skills. */
export function createSkills(): Skills {
  return {
    list: () => listSkills(),
    read: (name) => readSkill(name),
  }
}
