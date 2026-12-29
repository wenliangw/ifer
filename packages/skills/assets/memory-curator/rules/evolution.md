# Evolution rules

## 1. Tree layout

The memory tree has exactly one structure:

```text
scenarios/<scenario>/<kind>/[.../<area-folder>]/<leaf>.md
```

- `scenario`, `kind`, every area folder, and the leaf file name must be slugs; `kind` must be one of the six kinds.
- A leaf's path is its identity. There is no project, features, or records layer, and there are no id or title fields.
- **A leaf is a memory record**: an aggregate of one minimal, cohesive memory area. It may contain multiple closely related facts, but it is not “one fact per Markdown file”.
- **A folder is a pure scope container**: no summary, body, index, or record of its own. Its name is its description.
- One leaf has one kind, one `applies` group, and one clear semantic topic. Content of different kinds must live in different kind branches.
- The same path cannot contain both `foo.md` and `foo/`: when `foo.md` evolves, it becomes `foo/`, not both.
- On `split`, the old leaf file is neither kept nor archived; the old path becomes invalid and new child paths replace it.
- There is no per-fact id, folder summary, or pending state.

## 2. Local lookup

Inspect the tree through the memory tools, within the current scope:

- Start with `memory_ls` and no path to see the current scenario scope; use `memory_ls` to descend into folders and `memory_read` to inspect a leaf.
- Use `memory_search` only within the current scope and only when you know a keyword; do not search unrelated scenarios, kinds, or branches.
- Target leaf exists: read it with `memory_read` and keep the `fingerprint` from that latest read.
- Target path is a folder: do not write a record into the folder; inspect its children and handle a suitable child leaf, or create one if it does not exist.
- Neither target leaf nor folder exists: create a new leaf at the chosen path; parent folders are created by `memory_write`.
- If a target leaf and folder collide on the same stem, stop and skip; do not merge or delete them yourself.

## 3. Relation decisions

The action names below mean the corresponding `memory_write` / `memory_update` / `memory_split` tool call.

| Situation | Action |
|---|---|
| Candidate fails the worthiness gate | `skip` |
| Target leaf does not exist, and the target path is not a folder | `write` a new leaf |
| Target path is a folder and the child leaf does not exist | `write` a new child leaf under the folder |
| A leaf exists; candidate supplements, corrects, or adds a boundary to the same semantic area | `update` that leaf |
| A leaf exists; candidate belongs to an independent sub-area, or the leaf already spans multiple sub-areas | `split` that leaf into a folder plus child leaves |
| A leaf exists; candidate only duplicates existing content | `skip`; use `update` only for genuinely new evidence, boundaries, or conditions |
| Candidate is an independent new topic that does not belong to this leaf | Do not split this leaf; choose a new path for the candidate |
| Candidate requires a different kind | Create/process it in the corresponding kind branch; do not mix it into the current leaf |
| Candidate conflicts with leaf content and truth cannot be decided | `skip`, or report uncertainty to the pipeline |

When a leaf already exists for the same semantic area, do not create `foo-2.md`, `foo-new.md`, or a duplicate leaf; use `update`, or `split` when needed.

## 4. When to split

**Triggers** (one must hold, and at least two independent sub-areas must be needed):

- the current leaf already contains two or more independent sub-areas that one slug/topic cannot describe;
- a new candidate introduces an independent sub-area, and the current leaf as a whole can no longer remain cohesive;
- different content needs different `applies` / `enforcement` combinations that cannot share one leaf;
- the leaf body spans multiple independent judgments and, even after exceeding the reference line (about 300 words / one screen), still cannot remain one semantic area;
- later candidates keep landing in a child, and the child itself develops sub-areas (recursive split).

**Not reasons to split**:

- there are merely more examples, evidence, conditions, or boundaries for the same rule;
- the body merely got longer but can still be described by the same topic/path;
- only one sub-area emerged (update is enough; do not create a folder just to have one);
- the candidate is unrelated to the current leaf (choose another path instead of splitting it).

## 5. Split operation

Use `memory_split(path, children, expectedFingerprint)`.

Original leaf: `.../<stem>.md`. After split:

```text
.../<stem>/
  <child-slug-1>.md
  <child-slug-2>.md
  ...
```

- At least two children; child slugs must be valid and unique.
- The target folder must not exist; the old leaf must be protected by its fingerprint.
- Combine the old leaf's content with this candidate and distribute it across child leaves; **do not lose substantive content** and do not pile up duplicates.
- Every child must be a cohesive leaf with its own slug, body, kind, and `applies`.
- Omitted metadata is inherited from the parent: `when`, `applies`, `status`, `archive`, `author`, `created`, `source`, `supersedes`, `extra`; this candidate may override them; `updated` is the split time and `revision` starts at 1.
- Do not generate a folder summary, index file, or archive of the old leaf.
- The old leaf file is removed; do not retain it as a retired/history file.
- The old path is no longer valid; new child paths replace it. Any references to the old path must be updated.
- Do not leave a half-split folder on failure; the pipeline is responsible for rolling back or rejecting it.
- A child may be split again later under the same rules.

## 6. Update and write

- `memory_write`: only for a new leaf whose path does not exist; do not overwrite existing files, and do not write duplicate content.
- `memory_update`: patch only the target leaf. Merge and distil new content, replacing outdated judgments; do not simply append raw text.
- `memory_update` must carry the `expectedFingerprint` from the latest `memory_read`.
- Do not change path, kind, or scenario through `memory_update`; path/kind changes are tree evolution, not update.
- If an update would make one leaf mix multiple kinds, multiple sub-areas, or conflicting `applies`, split it or split the candidate instead.

## 7. User edits and conflicts

- Manual user edits are authoritative; never overwrite when `expectedFingerprint` does not match.
- On conflict, call `memory_read` again, use the latest fingerprint, and re-evaluate; do not blindly retry the same operation.
- When new evidence contradicts old content:
  - confirmed new fact or conclusion: update the relevant leaf and remove outdated content;
  - a costly mistake or lesson: use the `correction` branch; do not mix it into a fact leaf;
  - cannot confirm: `skip` and leave it in task context;
- Do not leave multiple contradictory leaf versions at the same time.

## 8. Naming

- File and folder names are descriptions; use lowercase kebab-case slugs (`a-z0-9` and `-`).
- The name describes a semantic area, not implementation details, dates, versions, task numbers, or source ids.
- Avoid names such as `new`, `old`, `tmp`, `misc`, `stuff`, `-2`, or `-3`.
- A folder keeps the original leaf stem; child names are narrower sub-areas.
- Do not duplicate slugs among siblings; one semantic area has only one leaf.
- Do not use a title field; do not use non-ASCII characters, spaces, or dots in path names.

## 9. Path updates

“Growth” is a refactor: the old leaf becomes a folder, child paths are the new addresses, and the old path becomes invalid. Memory has no stable leaf id and does not retain the old leaf file, so:

- after the write completes, every reference to the old path must be updated to the corresponding new child path;
- the current memory schema has no other memory-to-memory path references yet, but the pipeline or caller must pass the split's old-path → child-path mapping to the reference-update layer;
- do not use `supersedes` or a `retired` status as a substitute for the rule that the old leaf is not retained.
