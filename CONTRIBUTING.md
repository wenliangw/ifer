# Contributing to ifer

Thanks for considering a contribution. This project is early and the design is still
evolving, so a short conversation before a large change saves work on both sides.

## Requirements

- Node.js >= 26
- pnpm 11.5 (pinned by `packageManager` in `package.json`)

## Setup

```sh
pnpm install   # installs dependencies and, via prepare: husky, the git hooks
pnpm check     # typecheck + lint + test
```

If `git config --get core.hooksPath` is empty (for example after a manual reset), run
`pnpm run prepare` to restore `.husky/_`. Hook checks are not optional — do not use
`--no-verify` to get a commit through; fix the failure instead.

## Making a change

1. **Confirm the public API first.** Open an issue or discussion describing the interface
   (names, arguments, return shape, failure codes, edge cases) before implementing a new
   capability or changing an existing one. This project has paid for skipping that step.
2. Keep one change per commit or pull request, and add or update tests under
   `packages/<package>/tests/`.
3. Run `pnpm check` before committing.

## Code conventions

- TypeScript, ESM, run directly by Node 26 — no build step. `tsc --noEmit` is the type
  check; syntax that cannot be erased (`enum`, `namespace`, parameter properties) is off.
- Every package groups source into functional folders under `src/<responsibility>/`; all
  type declarations live in `src/types/`, and the package `index.ts` only re-exports
  (runtime values first, then types).
- Public capabilities live on instances (for example `config.get`); internal helpers are
  not exported.
- Function names read as actions. Builders and actions start with a verb
  (`buildSuccessResult`, `buildErrorChunk`, `parseMemoryPath`, `resolveMemoryRoot`,
  `findRuleContent`); predicates start with `is`/`has`; pure value projections may use a
  descriptive noun or end with `Of` (for example `messageOf`, `absolutePathOf`). Avoid bare
  noun names for functions that create or transform a value.
- A package never produces user-facing prose. Failures carry a stable `UPPER_SNAKE_CASE`
  code plus structured data; wording, translation and authorization belong to the host.
- Comments state facts only — compiler or library behavior, external constraints, contract
  semantics. Rationale and design discussion belong in the design docs or the commit
  message, not in the source.
- Dependency versions come from the `catalog:` in `pnpm-workspace.yaml`; add a version
  there and reference it as `catalog:` rather than pinning per package.

The repository style rules are enforced by `pnpm lint` (`scripts/style-check.ts`):

- Flow statements (`if` / `for` / `while` / `else`) always use braces; no nested ternaries.
- No `else` after a branch that already terminates (`return` / `continue` / `break` / `throw`).
- A package entry point exports runtime values before types, carries no comments other than
  its leading docblock, and keeps imports and exports in unbroken blocks.
- No blank lines inside an import block or a package entry point's export block.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/) in English:

```
type(scope): subject
```

`type` is one of `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `build`, `ci`,
`style`, `revert`. Keep the subject lowercase and imperative; `scope` is optional. The
message must be in English (a commit-msg hook rejects CJK characters).

Examples:

```
feat(config): add getRelativePath
fix(logger): report write failures as codes
docs: add README and CONTRIBUTING
```

Hooks installed by Husky:

- `pre-commit` runs `pnpm check`
- `commit-msg` runs Commitlint against the rules above

## Design documents

Read [`docs/architecture.md`](docs/architecture.md) before proposing structural changes —
its invariants are hard constraints. The design documents are written in Chinese and are
currently v0: decided on paper, not yet verified by implementation.

## License

By contributing, you agree that your contributions are licensed under the MIT License
(see [LICENSE](LICENSE)).