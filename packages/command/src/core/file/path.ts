import { lstatSync, realpathSync, statSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import type { SafePathResult } from '../../types/path.ts'
import { messageOf } from '../../utils/errors.ts'

function isInside(root: string, target: string): boolean {
  const rel = relative(root, target)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

function entryExists(path: string): boolean {
  try {
    lstatSync(path)
    return true
  } catch {
    return false
  }
}

function existingAncestor(path: string): string | undefined {
  let cursor = path
  while (true) {
    if (entryExists(cursor)) {
      return cursor
    }
    const parent = dirname(cursor)
    if (parent === cursor) {
      return undefined
    }
    cursor = parent
  }
}

/** Canonical absolute workspace root; throws when it is not an existing directory. */
export function canonicalRoot(root: string): string {
  if (!isAbsolute(root)) {
    throw new TypeError('root must be an absolute path')
  }
  let real: string
  try {
    real = realpathSync(root)
  } catch {
    throw new TypeError('root must be an existing directory')
  }
  if (!statSync(real).isDirectory()) {
    throw new TypeError('root must be a directory')
  }
  return real
}

/** Resolves `input` under the canonical `root`, rejecting escapes via `..` or symlinks. */
export function safePath(root: string, input: string): SafePathResult {
  const candidate = isAbsolute(input) ? resolve(input) : resolve(root, input)
  if (!isInside(root, candidate)) {
    return { ok: false, outside: true, reason: 'path is outside the workspace root' }
  }
  const ancestor = existingAncestor(candidate)
  if (ancestor === undefined) {
    return { ok: false, outside: true, reason: 'path has no existing ancestor' }
  }
  let real: string
  try {
    real = realpathSync(ancestor)
  } catch (error) {
    return { ok: false, outside: false, reason: messageOf(error) }
  }
  if (!isInside(root, real)) {
    return { ok: false, outside: true, reason: 'path escapes the workspace root through a symlink' }
  }
  return { ok: true, path: candidate }
}
