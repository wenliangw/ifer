/**
 * Style guard for the rules a compiler cannot express.
 *
 * `tsc` enforces unused code, exact optionality and erasable syntax; it says nothing
 * about bracing or ternary nesting. Rather than rely on review, these two rules get a
 * checker — the same reasoning as turning unused-import cleanup into `noUnusedLocals`.
 *
 * Scope is deliberate: this is a line-oriented heuristic, not a parser. It catches the
 * shapes that actually occur (a body on the same line as its condition) and stays silent
 * on anything it cannot read confidently. A miss is possible; a false alarm is not,
 * because a noisy guard gets disabled.
 *
 * Run: `node scripts/style-check.ts` (wired to `pnpm lint`).
 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const TARGETS = ['packages']

export interface Violation {
  readonly file: string
  readonly line: number
  readonly rule:
    | 'braces'
    | 'nested-ternary'
    | 'else-after-exit'
    | 'export-order'
    | 'index-comment'
    | 'statement-gap'
  readonly text: string
}

/** Blanks out string literals and comments so scanning does not trip over their contents. */
function strip(line: string): string {
  return line
    .replace(/`[^`]*`/g, '``')
    .replace(/'[^']*'/g, "''")
    .replace(/\/\/.*/g, '')
    .replace(/^\s*\*.*$/g, '')
}

const FLOW = /^(\s*)(if|for|while|else)\b/

function collectFiles(directory: string): string[] {
  const entries = readdirSync(directory)
  const files: string[] = []
  for (const entry of entries) {
    if (entry === 'node_modules') continue
    const path = join(directory, entry)
    if (statSync(path).isDirectory()) files.push(...collectFiles(path))
    else if (path.endsWith('.ts')) files.push(path)
  }
  return files
}

function indexAfterBalanced(text: string, open: number): number {
  let depth = 0
  for (let index = open; index < text.length; index += 1) {
    if (text[index] === '(') depth += 1
    else if (text[index] === ')') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

/**
 * A flow keyword must be followed by a block. `else if` and `else` are checked separately
 * because they have no condition of their own to balance.
 */
function checkBraces(text: string): boolean {
  const match = FLOW.exec(text)
  if (!match) return true

  const keyword = match[2]
  const rest = text.slice(match[0].length).trimStart()

  if (keyword === 'else') {
    return rest.startsWith('{') || rest.startsWith('if')
  }

  const open = text.indexOf('(', match.index)
  if (open === -1) return true
  const close = indexAfterBalanced(text, open)
  if (close === -1) return true

  const body = text.slice(close + 1).trimStart()
  return body.startsWith('{') || body === ''
}

/**
 * Counts runtime ternaries on one line. `?.` and `??` are not ternaries, and a `?` sitting
 * in a type annotation (`home?: string`) is an optional property, not a branch.
 */
function ternaryCount(text: string): number {
  let count = 0
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== '?') continue
    const previous = text[index - 1]
    const next = text[index + 1]
    // `?.`, `??` and an optional property's `?:` are not branches.
    if (next === '.' || next === '?' || next === ':') continue
    if (previous === ':') continue
    if (/[A-Za-z_0-9]/.test(next ?? '') && previous === ':') continue
    count += 1
  }
  return count
}

const TERMINATOR = /^(return|continue|break|throw)\b/

/**
 * An `else` after a branch that already terminated is redundant nesting: the block can
 * simply end and the next statement follows. Rewriting to guard clauses keeps the code
 * flat, and the exit makes the exclusivity obvious without an `else` to read.
 */
function checkElseAfterExit(lines: readonly string[], index: number): boolean {
  const text = (lines[index] ?? '').trimStart()
  if (!text.startsWith('} else')) return false

  // Walk back over blank lines and comments to the last real statement.
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const line = strip(lines[cursor] ?? '').trim()
    if (line === '' || line.startsWith('*')) continue
    return TERMINATOR.test(line)
  }
  return false
}

/**
 * A package entry point exports runtime values first, then types. Declarations are what a
 * caller reads to learn a package; they belong at the end, where the eye stops, rather
 * than interleaved with implementations.
 */
function checkExportOrder(path: string, lines: readonly string[]): boolean {
  if (!path.endsWith(`${join('src', 'index.ts')}`)) {
    return true
  }

  let sawType = false
  for (const line of lines) {
    const text = line.trimStart()
    if (text.startsWith('export type')) {
      sawType = true
      continue
    }
    if (text.startsWith('export {') && sawType) {
      return false
    }
  }
  return true
}

/**
 * A package entry point carries one leading docblock and nothing else in comments. Every
 * export is named after what it does, so a divider above a group restates the names.
 */
function checkIndexComments(path: string, lines: readonly string[]): Violation | null {
  if (!path.endsWith(`${join('src', 'index.ts')}`)) {
    return null
  }

  let inHeader = false
  let headerDone = false
  for (let index = 0; index < lines.length; index += 1) {
    const text = (lines[index] ?? '').trimStart()

    if (!headerDone && text.startsWith('/**')) {
      inHeader = true
      continue
    }
    if (inHeader) {
      if (text.startsWith('*/')) {
        inHeader = false
        headerDone = true
      }
      continue
    }
    if (text.startsWith('//') || text.startsWith('/*')) {
      return {
        file: relative(process.cwd(), path),
        line: index + 1,
        rule: 'index-comment',
        text: 'comments other than the leading docblock do not belong in a package entry point',
      }
    }
  }
  return null
}

const STATEMENT = /^(import|export)\b/

interface StatementRange {
  readonly start: number
  readonly end: number
  readonly kind: 'import' | 'export'
}

/** Top-level import and export statements, with the line span each occupies. */
function statementRanges(lines: readonly string[]): StatementRange[] {
  const ranges: StatementRange[] = []
  for (let index = 0; index < lines.length; index += 1) {
    const text = lines[index] ?? ''
    if (!STATEMENT.test(text)) {
      continue
    }
    const kind = text.startsWith('import') ? 'import' : 'export'
    let depth = text.split('{').length - text.split('}').length
    const start = index
    while (depth > 0 && index + 1 < lines.length) {
      index += 1
      depth += (lines[index] ?? '').split('{').length - (lines[index] ?? '').split('}').length
    }
    ranges.push({ start, end: index, kind })
  }
  return ranges
}

/**
 * A run of imports is one list, and so is the re-export list of a package entry point:
 * a blank line inside either splits something that reads as a single unit.
 *
 * Exports elsewhere in a module are separate declarations, where a blank line is the
 * normal separation, so only the entry point is checked for them.
 */
function checkStatementGaps(lines: readonly string[], path: string): Violation[] {
  const violations: Violation[] = []
  const ranges = statementRanges(lines)
  const isEntryPoint = path.endsWith(join('src', 'index.ts'))

  for (let index = 1; index < ranges.length; index += 1) {
    const previous = ranges[index - 1]
    const current = ranges[index]
    if (!previous || !current || previous.kind !== current.kind) {
      continue
    }
    if (current.kind === 'export' && !isEntryPoint) {
      continue
    }
    const gap = lines.slice(previous.end + 1, current.start)
    if (gap.length === 0 || !gap.every((line) => line.trim() === '')) {
      continue
    }
    violations.push({
      file: '',
      line: current.start + 1,
      rule: 'statement-gap',
      text: 'blank line inside a statement block',
    })
  }

  return violations
}

export function checkFile(path: string, root: string): Violation[] {
  const violations: Violation[] = []
  const lines = readFileSync(path, 'utf8').split('\n')

  for (const gap of checkStatementGaps(lines, path)) {
    violations.push({ ...gap, file: relative(root, path) })
  }

  const indexComment = checkIndexComments(path, lines)
  if (indexComment) {
    violations.push(indexComment)
  }

  if (!checkExportOrder(path, lines)) {
    violations.push({
      file: relative(root, path),
      line: 1,
      rule: 'export-order',
      text: 'a value export follows a type export; put runtime exports first',
    })
  }

  for (let index = 0; index < lines.length; index += 1) {
    const text = lines[index] ?? ''
    const bare = strip(text)
    if (bare.trim() === '') continue

    if (!checkBraces(bare)) {
      violations.push({ file: relative(root, path), line: index + 1, rule: 'braces', text: text.trim() })
    }

    if (checkElseAfterExit(lines, index)) {
      violations.push({
        file: relative(root, path),
        line: index + 1,
        rule: 'else-after-exit',
        text: text.trim(),
      })
    }

    // Two ternaries in one expression means one is nested inside the other's branch.
    if (ternaryCount(bare) > 1) {
      violations.push({
        file: relative(root, path),
        line: index + 1,
        rule: 'nested-ternary',
        text: text.trim(),
      })
    }
  }

  return violations
}

export function checkTree(root: string): Violation[] {
  const violations: Violation[] = []
  for (const target of TARGETS) {
    const directory = join(root, target)
    for (const file of collectFiles(directory)) {
      violations.push(...checkFile(file, root))
    }
  }
  return violations
}

if (import.meta.main !== false) {
  const violations = checkTree(ROOT)
  if (violations.length === 0) {
    console.log('style: clean')
  } else {
    for (const violation of violations) {
      console.error(`${violation.file}:${violation.line}  ${violation.rule}  ${violation.text}`)
    }
    console.error(`\nstyle: ${violations.length} violation(s)`)
    process.exitCode = 1
  }
}
