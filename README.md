# ifer

**Memory as the foundation; plan before acting; every result provable.**

ifer is an agent runtime built on one substrate — memory — that compiles rules and context
into a plan before execution and executes that plan with verifiable outcomes.

> **Status: early development.** The design is written down in [`docs/`](docs/), currently in
> Chinese. Ten packages exist so far: `@ifer-ai/config`, `@ifer-ai/logger`, `@ifer-ai/llm`,
> `@ifer-ai/command`, `@ifer-ai/memory`, `@ifer-ai/memory-pipeline`, `@ifer-ai/runtime`,
> `@ifer-ai/context`, `@ifer-ai/skills` and `@ifer-ai/harness`; all are private to the workspace
> and not published to npm yet. The root package `@ifer-ai/workspace` is only the private monorepo workspace.
> `@ifer-ai/harness` contains the minimal agent orchestration layer, `@ifer-ai/runtime` contains
> a neutral tool-calling execution loop and a minimal append-only session/event log, and
> `@ifer-ai/context` contains minimal deterministic context assembly. Memory has a file-backed
> memory tree with scope-bound memory tools; context compression, the full runtime, roadmap and
> host layers are still at the design stage.

## Design in brief

- **Memory is the only substrate.** Rules, skills, conversation and roadmaps are all memory.
- **Plan, then execute.** A roadmap is an execution contract: acceptance criteria are
  frozen at planning time and evaluated by the harness, not self-reported by the model.
- **Everything the model sees is recorded.** Any input to a model request must be
  reconstructible from the event log.
- **UI state is folded from events**, never read from in-process objects.

See [`docs/architecture.md`](docs/architecture.md) for the full statement and its invariants.

## Repository layout

```
packages/
  config/   @ifer-ai/config — read/write/check one YAML config file
  logger/   @ifer-ai/logger — message emission only; hosts render
  llm/      @ifer-ai/llm — streaming chat completions and tool calls (OpenAI + Claude)
  command/  @ifer-ai/command — local read_file / write_file / bash tools
  context/  @ifer-ai/context — minimal deterministic context assembly
  memory/   @ifer-ai/memory — file-backed memory tree and model-facing memory tools
  memory-pipeline/ @ifer-ai/memory-pipeline — tool-calling memory curation loop
  runtime/  @ifer-ai/runtime — neutral tool-calling loop, tool registry and session event log
  skills/   @ifer-ai/skills — built-in skill registry and rules loader
  harness/  @ifer-ai/harness — minimal agent orchestration layer
docs/       design documents (Chinese, v0)
scripts/    style-check.ts — repository style guard
```

## Getting started

Requirements: Node.js >= 26 and pnpm 11.5 (declared as `packageManager`).

```sh
pnpm install   # also runs prepare: husky, which installs the git hooks
pnpm check     # typecheck + lint + test
```

## Packages

### `@ifer-ai/config`

One YAML file behind an eight-method surface. Failures are stable codes, never prose.

```ts
import { createConfig } from '@ifer-ai/config'

const config = createConfig({ file: '.ifer/config.yaml' })

const result = config.get<string>('llm.active')
if (result.success) {
  console.log(result.data)
}

config.write('llm.active', 'deepseek-chat')
config.check() // []
```

`createConfig()` defaults to `~/.ifer/config.yaml`. Every result is `{ success, data } & LogResult`:
success carries the data with `{ code: 'CONFIG_SUCCESS', logType: 'info' }`, failure carries
`data: null` with a `CONFIG_*` code at error level (plus an optional `reason`). `write` creates
the file if missing, keeps hand-written comments, and never validates — call `check` when a
shape must hold.

### `@ifer-ai/logger`

Emission only. A logger carries what happened and stops there; rendering is the host's job.

```ts
import { createLogger, toStderr } from '@ifer-ai/logger'

const logger = createLogger({ output: toStderr })
logger.info('APP_STARTED', 'ifer started')
```

Every entry is `{ code: string, message: string, type: 'info' | 'warn' | 'error' }`.
A host substitutes its own `output` to colour, translate or forward those entries.
Types (including `LogResult`) are imported separately from `@ifer-ai/logger/types`.

### `@ifer-ai/llm`

Chat completions over two protocols: OpenAI-compatible `/chat/completions` and the Claude
Messages API (`/v1/messages`), selected per model with `protocol`. Streaming text, reasoning
deltas and tool calls; it does not execute tools or read files.

The `llm` section of the user-level config is a model catalog:

```yaml
llm:
  active: deepseek-chat
  models:
    deepseek-chat:
      displayName: DeepSeek Chat
      protocol: openai              # openai (default) | claude
      baseUrl: https://api.deepseek.com/v1
      model: deepseek-chat
      apiKey: sk-...
      description: primary chat model
      contextLength: 131072
      maxOutputTokens: 8192
      timeoutMs: 60000
```

`protocol: claude` uses the Claude Messages API: `baseUrl` is the Anthropic origin (or one
ending in `/v1`), `maxOutputTokens` is required, and the adapter maps `system`, `tool_use`
and `tool_result` messages to Claude's shapes and sends `x-api-key` plus `anthropic-version`.
`openai` keeps the `Authorization: Bearer` chat-completions protocol.

```ts
import { createLLM } from '@ifer-ai/llm'

const llm = createLLM(config) // injected @ifer-ai/config instance
const models = llm.model.list() // { id, displayName, description?, contextLength?, protocol, model, isActive }[]

llm.model.set('deepseek-chat') // validates and persists llm.active through config
const active = llm.model.get() // currently active model metadata

for await (const chunk of llm.stream({
  messages: [{ role: 'user', content: 'hi' }],
  tools: [{ name: 'lookup', description: '...', parameters: { type: 'object' } }],
})) {
  if (chunk.type === 'text') {
    process.stdout.write(chunk.delta)
  }
}
```

`createLLM` takes an injected `@ifer-ai/config` instance and imports only its `Config` type;
config errors surface as failed results/stream error chunks instead of throwing.
`llm.model.list()` returns the configured catalog for a model picker without credentials or
base URLs. `llm.model.get()` returns the active model; `llm.model.set(id)` validates the id and
persists `llm.active` through the injected config. `stream()` always uses the active model and
yields `text` / `reasoning` deltas, complete `tool-call` chunks (arguments stay the raw JSON
string), optional `usage`, then either `finish` or a terminal `error` chunk. Expected failures
carry `LLM_*` codes in the `LogResult` shape and never throw. Tool call fragments are assembled
in this package.

`createConservativeTokenizer()` exports an upper-bound token counter for text, messages, tools
and requests. It counts UTF-8 bytes plus framing overhead and may overcount; precise provider
tokenizers can implement the `Tokenizer` interface later.

### `@ifer-ai/command`

Local file and bash commands bound to a workspace root. `createCommand({ root })` returns
model-facing tool definitions plus one executor; file paths and bash cwd stay inside the root.

```ts
import { createCommand } from '@ifer-ai/command'

const command = createCommand({ root: '/abs/workspace' })

const tools = command.definitions() // read_file / write_file / bash
const result = await command.execute(call.name, call.arguments, { signal })

if (result.success) {
  const toolResult = JSON.stringify(result.data) // pass to the model as tool content
}
```

Expected tool outcomes — including non-zero exit codes, missing files, path escapes, invalid
arguments and timeouts/aborts — are `success: true` with raw JSON in `data`; `success: false`
is reserved for unexpected program errors. The bash result is the raw
`{ exitCode, stdout, stderr }` (stdout/stderr are not trimmed or merged); `read_file` returns
`{ content }`, `write_file` returns `{ path, bytes }`, and tool errors are `{ error, message }`.
The runtime serializes `data` for the model and owns logging and timing; the package never
writes logs.

### `@ifer-ai/runtime`

Neutral execution engine. It owns the mechanical tool-call loop, tool dispatch and an
append-only session/event log; it knows nothing about memory, rules, roadmap, harnesses or UI.
A toolset is any object with `definitions()` and `execute(name, argumentsText)`.

```ts
import { createRuntime } from '@ifer-ai/runtime'

const runtime = createRuntime({ llm, maxSteps: 8 })
const result = await runtime.run({
  messages: [...],
  toolsets: [memoryToolset],
})
```

`run` returns a `RuntimeResult<RuntimeOutcome>` with the full message history, final text and
step count, or a failure code. Unknown or throwing tool calls are returned to the model as
tool content. `createToolRegistry(toolsets)` is also exported for a flat tool catalog and
dispatch by name.

Sessions are file-backed JSONL event logs under an absolute root:

```ts
import { createFileSessionStore } from '@ifer-ai/runtime'

const store = createFileSessionStore({ root: '/abs/sessions' })
const created = await store.create()
if (created.success) {
  const session = created.data
  // raw events: session.events()
  // derived views: session.messages(), session.steps()
  const reopened = await store.open(session.id)
}
```

`store.create()` / `store.open(id)` return `SessionResult`; each event gets an event id, a
monotonic `seq` and a timestamp. With a harness-attached session, runtime writes
`step/requested` (the exact messages and tool definitions), `step/responded`, `tool/completed`
and step lifecycle events; the harness writes `turn/started`, `turn/completed` and
`turn/failed`. Raw events are never compressed; context compression is a separate
harness/context-assembly policy and is not implemented here yet.

### `@ifer-ai/context`

Minimal deterministic model-context assembly and validation. It prepends instructions and
optional routed memory candidates to conversation messages. It does not call models, choose
routes or compress.

```ts
import { createContext } from '@ifer-ai/context'

const context = createContext()
const { messages } = context.assemble({
  instructions: '...',
  messages: [...history, { role: 'user', content: '...' }],
  candidates: routeResult.data,
})
```

Candidates are rendered in order under `## Applicable memory` with their path, enforcement,
`when`, and body. The harness uses this assembler for base instruction/history assembly;
route candidates are not automatically passed into `run` yet.

`context.validate({ ...input, tools, budget: { contextLength, maxOutputTokens } })` returns
`{ ok, inputTokens, inputBudget, contextLength, maxOutputTokens, reason? }`. Validation counts
the assembled messages and tool definitions with the default conservative tokenizer (UTF-8
bytes plus overhead; it may overestimate). It is explicit: `harness.run` does not call it
automatically yet. A custom `Tokenizer` can be supplied via `createContext({ tokenizer })`.

### `@ifer-ai/memory`

File-backed memory tree. A leaf is one Markdown file at
`scenarios/<scenario>/<kind>/<area...>.md`; the path is its identity, and `scenario` / `kind`
are derived from that path. Folders are pure scope containers with no summaries or metadata.
The package exposes ls/read/list/check/search/route plus write/update/split, and a
scope-bound model-facing toolset; the dedicated memory pipeline lives in
`@ifer-ai/memory-pipeline`.

```ts
import { createMemory } from '@ifer-ai/memory'

const tree = createMemory({ root: '/abs/data' })

const leaf = await tree.read('scenarios/code/taste/code-development-norms.md')
if (leaf.success) {
  leaf.data.path        // path is the identity
  leaf.data.scenario    // derived: code
  leaf.data.kind        // derived: taste
  leaf.data.body
  leaf.data.fingerprint // SHA-256 of the complete file
}
await tree.list()
await tree.check() // invalid paths/frontmatter; valid leaves stay usable
```

`write(path, input)` creates a new leaf and its missing parent folders. `update(path, input,
{ expectedFingerprint })` patches an existing leaf; a stale fingerprint fails with
`MEMORY_CONFLICT`, so a user edit is never silently overwritten.

`split(path, children, { expectedFingerprint })` evolves a leaf into a folder: the old leaf
file is removed and children are written under `<leaf stem>/`. Child metadata defaults to the
parent's and can be overridden per child; old leaves are not retained.

Leaf frontmatter carries only the semantic fields: `when`, `applies`, `status`, `archive`,
`author`, `created`, `updated`, `revision`, `supersedes` and `source` (unknown top-level
fields are preserved in `extra`). Path-derived fields (`id`, `kind`, `title`, `scope`,
`scenario`, `project`) are not written and are rejected if present. Kinds are `wiki`,
`decision`, `taste`, `correction`, `tool` and `convention`.

Splitting a leaf evolves its file into a folder of smaller leaves, so scope gets smaller with
path depth (for example `code-development-norms.md` becomes a folder containing
`component-development-norms.md` and siblings).

`ls(path?)` lists immediate child folders and leaf summaries (without bodies) for a
folder path; omitted, it lists the scenario level. `search(query, { scenario, prefix?,
kinds?, statuses?, caseSensitive?, limit? })` performs
literal matching over the path description, body and `when`, scoped to one scenario and an
optional folder prefix. `route({ scenario, prefix?, node })` returns active, non-archived
leaves whose `applies` matches, ordered must → should → info, then newest `updated`, then
path. `list(prefix?)` narrows listing to a folder subtree; searches and routes stay inside
the requested scope.

`createMemoryToolset({ memory, scenario, prefix?, source?, allowWrite? })` exposes
model-facing tools with JSON schemas. Read-only tools are `memory_ls`, `memory_read`, and
`memory_search`; `allowWrite: true` adds `memory_write`, `memory_update`, and
`memory_split`. The toolset rejects paths outside its scope, and `memory_write` attaches
the runtime `source`; updates preserve existing source and splits inherit parent metadata.

The dedicated memory pipeline lives in `@ifer-ai/memory-pipeline`; runtime/harness
integration is a later slice.

### `@ifer-ai/skills`

Read-only registry for built-in skills and their rule documents. The registry returns a
skill list with `name`, `description`, `source` and `editable`; `read(name)` returns the full
`SKILL.md` plus its rule files. Built-in skills ship in the package and are marked
`editable: false`; user-supplied skills can be added as another source later.

Built-in skill and rule assets are written in English; the project's design docs remain in Chinese.

```ts
import { createSkills } from '@ifer-ai/skills'

const skills = createSkills()
const list = await skills.list()
const skill = await skills.read('memory-curator')
if (skill.success) {
  skill.data.rules.map((rule) => rule.path)
}
```

### `@ifer-ai/memory-pipeline`

Dedicated memory curation pipeline. It loads the `memory-curator` skill and rules from
`@ifer-ai/skills`, exposes scope-bound memory tools to the model, and runs a tool-calling
loop. The model inspects memory with `memory_ls` / `memory_read` / `memory_search` and
performs at most one `memory_write` / `memory_update` / `memory_split` through
`@ifer-ai/memory`; no mutation means `skip`.

```ts
import { createMemoryPipeline } from '@ifer-ai/memory-pipeline'

const pipeline = createMemoryPipeline({ memory, skills, llm })
const result = await pipeline.process({
  scenario: 'code',
  candidate: '...',
  source: { thread, node, evidence },
})
```

The model calls tools; the pipeline binds the scenario scope, injects source for new leaves,
validates tool arguments, and enforces at most one mutation per run. `source` is required on
every candidate; the final plain-text reply becomes the outcome reason.

### `@ifer-ai/harness`

The minimal agent orchestration layer. It prepends instructions, passes the allowed toolsets to
`@ifer-ai/runtime`, and can bind to a `Session` to record turn events and derive conversation
history. It still contains no UI, transport, storage, sandbox or runtime loop; context selection
and injection remain outside the harness.

```ts
import { createHarness } from '@ifer-ai/harness'

const harness = createHarness({
  runtime,
  instructions: 'Use the memory tools when relevant.',
  toolsets: [memoryToolset],
  session, // optional
})
const result = await harness.run({ message: 'What do we remember?' })
```

Without a session, `run({ message, history? })` builds `[system, ...history, user]` and
delegates to the runtime. With a session, `history` must be omitted; prior messages come from
`session.messages()`, and the harness appends `turn/started`, calls the runtime with the session
and turn id, then appends `turn/completed` or `turn/failed`. Read-only memory tools can be passed
in; write tools remain reserved for the dedicated memory pipeline.

`createHarness({ ..., memory: { store, pipeline, scenario } })` wires the memory tree and the
existing memory-pipeline into the harness. `harness.curateMemory({ session, turnId, candidate,
evidence? })` curates an explicit candidate for a completed session turn: the source is
`{ thread: session.id, evidence: <final response event id> }` and contains no nodeId. It does
not auto-extract candidates, create a roadmap record node or imply task context.

`harness.routeMemory({ node: { kind, tags? }, prefix? })` returns the candidate leaves selected
by `memory.route` for the configured scenario. It does not inject them, apply a budget, trim
them or write a manifest; the context layer decides what to do with the candidates.

## Documentation

| Document | What it covers |
| --- | --- |
| [Architecture](docs/architecture.md) | Invariants, layering, module boundaries |
| [Memory schema](docs/memory-schema.md) | Current memory tree, operations, tools, and pipeline contract |
| [Roadmap schema](docs/roadmap-schema.md) | Nodes, `done_when`, handoff, failure classification |
| [Runtime and UI](docs/runtime-and-ui.md) | Command/event surfaces, transports, host forms |
| [Tech stack](docs/tech-stack.md) | Runtime, framework, sandbox, dependency budget |
| [Memory curator skill](packages/skills/assets/memory-curator/SKILL.md) | How the memory pipeline distils and evolves memory |

The design docs are in Chinese; the code, comments and commit messages are in English.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)