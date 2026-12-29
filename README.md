# ifer

**Memory as the foundation; plan before acting; every result provable.**

ifer is an agent runtime built on one substrate — memory — that compiles rules and context
into a plan before execution and executes that plan with verifiable outcomes.

> **Status: early development.** The design is written down in [`docs/`](docs/), currently in
> Chinese. Five packages exist so far: `@ifer-ai/config`, `@ifer-ai/logger`,
> `@ifer-ai/llm`, `@ifer-ai/command` and `@ifer-ai/memory`; all are private to the workspace and
> not published to npm yet. Memory has a first core slice; the runtime, roadmap and host layers
> are still at the design stage.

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
  memory/   @ifer-ai/memory — file-backed prose memory, literal search and deterministic route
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

### `@ifer-ai/memory`

File-backed prose memory: one Markdown file per record, YAML frontmatter plus a free-form body.
The memory root is the source of truth; this first slice has no database, no session log, no
embeddings and no MCP surface.

```ts
import { createMemory } from '@ifer-ai/memory'

const memory = createMemory({ root: '/abs/data/memory' })

const created = await memory.write({
  kind: 'decision',
  scope: 'scenario',
  scenario: 'code',
  title: 'Use files as the source of truth',
  when: ['when choosing a storage layer'],
  applies: {
    scenarios: ['code'],
    nodes: ['planning'],
    tags: ['architecture'],
    enforcement: 'should',
  },
  body: '## Why\n\n...',
})
if (created.success) {
  await memory.patch(
    created.data.id,
    { title: 'Use files as the truth' },
    { expectedFingerprint: created.data.fingerprint },
  )
}
await memory.search('cache') // literal title/when/body search
await memory.route({ scenario: 'code', node: { kind: 'planning', tags: ['architecture'] } })
await memory.list({ status: 'active' })
await memory.check() // malformed files; valid records stay usable
```

`root` must be an absolute existing directory. `write` stores records at
`scenarios/<scenario>/records/<kind>/<id>.md` (project scope adds
`features/<project>/`), defaults `status: active` and `author: agent`, and returns a derived
SHA-256 `fingerprint`. `patch` needs the current fingerprint (and optionally revision) so user
edits are not silently overwritten. `route` is deterministic: active, non-archived, routable
records by scenario, node kind, node tags and `must`. This v0 does not implement session logs,
SQLite, MCP, task context, roadmap or background consolidation.

## Documentation

| Document | What it covers |
| --- | --- |
| [Architecture](docs/architecture.md) | Invariants, layering, module boundaries |
| [Memory schema](docs/memory-schema.md) | Record fields, states, storage, routing |
| [Roadmap schema](docs/roadmap-schema.md) | Nodes, `done_when`, handoff, failure classification |
| [Runtime and UI](docs/runtime-and-ui.md) | Command/event surfaces, transports, host forms |
| [Tech stack](docs/tech-stack.md) | Runtime, framework, sandbox, dependency budget |
| [Writing `when`](docs/when-writing.md) | How a `record` node distils memory |

The design docs are in Chinese; the code, comments and commit messages are in English.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)