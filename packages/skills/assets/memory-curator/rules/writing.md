# Writing rules

These rules apply to candidates entering the memory pipeline. They do not automatically scan session logs. Candidates may come from a `record` node or an explicit user request; regardless of source, they must pass the worthiness gate first.

## 1. Worthiness gate: all three must hold

| # | Criterion | Must be able to answer | Counterexample |
|---|---|---|---|
| 1 | **Has a definite read path** | Where will it be read next: which scenario/kind/area? | “Might be useful someday”, or cannot land in the memory tree |
| 2 | **Still holds for another task** | Does it describe a reusable fact, rule, or trade-off rather than a special case of this task? | “Skip tests this time”, transient state of this task |
| 3 | **Expensive to rediscover** | Will someone fall into the same trap or re-derive it? | One-off process, casual note, common sense |

All three are **AND**, not OR. If one fails, `skip`; leave it in task context, not long-term memory.

Do not write: raw logs or tool output, execution narration, to-dos/commitments/plans, unverified guesses, duplicates of existing content, or temporary decisions that only hold for this task. If you are unsure whether it is worth remembering, do not remember it.

Mistakes are allowed and can be corrected later; over-recording is not. The default action is `skip`; persist only what has genuine long-term value.

## 2. Choose a kind: ask in order; stop at the first hit

| kind | What it answers | Typical content |
|---|---|---|
| `convention` | What are the rules here? (Constrains behavior without explaining why) | “Run the checks before committing” |
| `decision` | Why was this chosen? Would reversing it require knowing why? | “Chose C over A/B: both A and B block” |
| `wiki` | What is it, how is it organized, and what constraints apply? (Facts) | Project facts, requirement facts, documentation facts |
| `correction` | What did I get wrong, and what did it cost? | “Misunderstanding shared types caused…; next time…” |
| `taste` | What approach has the user approved? | Preferences or style confirmed by an artifact |
| `tool` | What judgment step is being skipped? (Clear input/output and repeatable) | Reusable tool or process knowledge |

Selection order:

```text
Q1 Is it a rule (constraining behavior)? → convention
Q2 Does reversing it require knowing why? → decision
Q3 Is it a fact, structure, or constraint? → wiki
Q4 Is it a costly mistake and correction? → correction
Q5 Is it a user-approved preference from an artifact? → taste
Q6 Is it a repeatable judgment step? → tool
None of the above → skip
```

- `wiki` means **facts only**, not the whole memory system; decisions, tastes, corrections, tools, and conventions remain separate.
- Boundary between `convention` and `decision`: does reversing it require knowing the reason? Yes → `decision`; no, it is just a rule → `convention`.
- Do not invent a reason to justify `decision`; it may simply be `convention` or `wiki`.
- One leaf has exactly one kind. If a candidate mixes kinds, split it into independent candidates/leaves; do not mix them.

## 3. Semantic distillation

### 3.1 `when`: write situations, not summaries

`when` answers “under what circumstances should this be recalled?”, not a restatement of the body. Prefer three kinds of entries:

1. **Situation**: what work or judgment needs it;
2. **Sign**: an observable, triggering signal;
3. **Boundary**: when it does **not** apply.

Example:

```yaml
when:
  - when deciding whether to reuse an existing framework or package
  - when you notice yourself comparing two existing libraries
  - not applicable to single-file scripts, where creating a repository is not worth it
```

- Do not write only a content summary.
- An empty `when` is allowed, but such a leaf is an archive and should not be routed. Do not invent a plausible-sounding situation.
- When generalizing, write the boundary at the same time; making the content merely abstract will let it expand indefinitely.

### 3.2 `applies`: an index derived from `when`

`applies` is for retrieval and routing, not a second narrative. Fill only values derivable from `when`:

- `scenarios`: may be empty; the path's scenario already scopes the leaf. If present, it must include/match the current path's scenario and must not cross to another scenario.
- `nodes`: use only the roadmap's existing node-kind vocabulary; do not invent terms.
- `tags`: noun phrases such as components, caching, release, types.
- `enforcement`: use `must` only for genuinely mandatory constraints, `should` for strong recommendations, and `info` for reference. Do not fill fields just to make it look complete.

`applies` may be entirely empty (archive-style), but do not fill it arbitrarily. If `applies` conflicts with `when`, fix `when` first or re-distil.

### 3.3 `body`: write judgments, not process

Write:

- the current conclusion or fact itself;
- reasons, premises, conditions, boundaries, and exceptions;
- evidence clues sufficient to verify it.

Do not write:

- “First I tried A, then B, then…” process narration;
- raw logs, full conversations, long quotations, tool output;
- transient state, to-dos, or commitments for this task.

The body is a judgment, not a changelog. One leaf carries one cohesive semantic area. If the body needs to expand into multiple independent sub-areas, go back to `rules/evolution.md` and decide whether to split.

**Reference line**: keep a single leaf's body to roughly one screen (about 300 words). Exceeding it is not an automatic failure; check whether it contains multiple sub-areas or should be split. If it is genuinely still one cohesive area, keep it.

### 3.4 `source`: supplied by the pipeline

The pipeline attaches `source` to new leaves. It uses:

- `thread`: the originating session;
- `node`: the originating node;
- `evidence`: where the evidence lives (for example a task-context entry id, file, or citation).

Do not pass `source` in memory tool arguments. The pipeline already validates that the input has a traceable anchor; if it does not, the pipeline rejects the candidate. Updates preserve the existing provenance and splits inherit parent metadata.

### 3.5 Other fields

- The pipeline and memory store own `status`, `archive`, `author`, `created`, `updated`, `revision`, `source`, and `fingerprint`; do not pass them in tool arguments.
- New leaves are `active`, not archived, and authored by `agent`.
- `supersedes` is a valid content field for `memory_write`, `memory_update`, and `memory_split` children, but use it only when genuinely recording which older record is replaced; never use it to archive a leaf during split (the old leaf is removed).
- Do not write path-derived fields (`id`, `title`, `scope`, `scenario`, `project`, `kind`) into frontmatter.
- Do not use `extra` for temporary information.

## 4. Less is enough

- `skip` is a normal result, not a failure;
- if there is a conflict, state the conflict rather than picking a side just to have something to write;
- an explicit user request to “remember this” still enters the candidate flow: find a readable path, distil it, and check for duplicates;
- memory can be wrong, but it must be correctable; misrecording, over-recording, and duplicating are worse than writing less.
