# Examples and anti-patterns

## Example 1: a leaf grows into a folder (taste)

Initially:

```text
scenarios/code/taste/code-development-norms.md
```

It starts as one set of code development norms. As requirements and architecture evolve, independent sub-areas appear inside the norms (components, design language, tools, types). The response is not to pile more rules into one leaf, but to evolve the leaf into a folder:

```text
scenarios/code/taste/code-development-norms/
  component-development-norms.md
  design-language-norms.md
  tool-norms.md
  type-norms.md
```

- The old file `code-development-norms.md` is removed; the folder itself has no summary or index.
- Each child inherits parent metadata such as taste/author/created and overrides `when` / `applies` as needed.
- All four children are cohesive leaves.
- When `component-development-norms.md` later develops sub-areas, it evolves further:

```text
scenarios/code/taste/code-development-norms/component-development-norms/
  base-component-development-norms.md
  business-component-development-norms.md
  component-communication.md
```

“Every growth is a refactor”: the path deepens, the scope narrows, and the old leaf is not retained.

## Example 2: corrections split by scenario (correction)

Initially there is one correction leaf:

```text
scenarios/code/correction/shared-type-mistake.md
```

Later the same misjudgment appears in several real scenarios with different handling, so one leaf loses cohesion:

```text
scenarios/code/correction/shared-type-mistake/
  service-a-boundary.md
  service-b-boundary.md
```

The old leaf is removed; the new leaves are named after the actual scenarios. Each child explains under what conditions the mistake occurs, what it cost, and how to avoid it. When only one more example from the same scenario arrives, do not split; update the original leaf.

## Example 3: update, not split

Existing leaf:

```text
scenarios/code/taste/code-development-norms/component-development-norms.md
```

The candidate is “component boundaries need one more applicability condition”. It still belongs to the component development norms semantic area, and `when` / `applies` do not need to diverge:

- Action: call `memory_update` on that leaf.
- Fold the new condition into the existing body, or replace an outdated boundary.
- Do not create `component-development-norms-2.md`, and do not split into a folder.
- Use the fingerprint from the read; if the user edited the file, read it again first.

## Example 4: candidates that should be skipped

None of these should be written into long-term memory:

- “Skip tests this time”: a temporary decision for this task;
- “The environment is slow today”: transient state;
- “Tried A, got an error, then tried B”: process narration;
- pasting raw tool output: a raw log;
- the same component norm already present in the leaf: duplicate;
- “We should refactor later”: a to-do/commitment with no readable path;
- a vague feeling of the wrong kind: leave it in task context.

`skip` is a normal result, not a failure.

## Example 5: choosing a kind

- “Run `pnpm check` before committing”: `convention` (constrains behavior without explaining why);
- “Chose pnpm: the workspace needs consistent cross-platform dependency resolution, and yarn is unstable in CI”: `decision` (reversing it requires knowing why);
- “This repository manages packages with pnpm workspaces”: `wiki` (project fact);
- “Putting shared types in the API layer caused a circular dependency — that was a misunderstanding”: `correction`;
- “User-approved: write the recoverable action before the reason in error messages”: `taste`;
- “Before checking whether `NODE_OPTIONS` is polluted by the outer shell, print the parent process environment”: `tool`.

If one candidate mixes “fact + why it was chosen”, split it into different leaves/operations; do not write one leaf with mixed kinds.

## Example 6: split failure / conflict

- The fingerprint at read time is `A`; the user manually changed the file and it is now `B`: do not overwrite. Call `memory_read` again, use the latest fingerprint, and re-evaluate.
- The target folder already exists: do not overwrite or merge the folder; treat it as an already-evolved area and continue evaluating its children.
- Only one child, duplicate slugs, invalid slugs, or a target folder/leaf conflict: do not split; report uncertainty/`skip` or fix the plan.

## Anti-patterns

- ❌ One fact per Markdown file.
- ❌ Multiple leaves for one semantic area: `foo.md`, `foo-2.md`, `foo-new.md`.
- ❌ `index.md` or summary files inside folders.
- ❌ Keeping the old leaf as retired/archive/supersedes during split.
- ❌ Assigning per-fact ids.
- ❌ Writing `id/kind/title/scope/scenario/project` into frontmatter.
- ❌ `pending` or waiting-for-approval states.
- ❌ Writing execution traces, logs, or to-dos into memory just to be “complete”.
- ❌ Whole-tree search or scanning unrelated scenarios/kinds.
- ❌ Overwriting a user edit by skipping fingerprint protection.
- ❌ Updating or splitting without a fresh `memory_read` fingerprint.
- ❌ Calling more than one mutation tool in one run.
- ❌ Passing source, author, status, archive, or store metadata in memory tool arguments.
- ❌ Splitting merely because the body is long; semantic divergence is the cause.
- ❌ Mixing different kinds into one leaf; `wiki` is not a dumping ground for everything that is not a fact.
