# ifer

**Memory as the foundation; plan before acting; every result provable.**

ifer is an agent runtime built on one substrate — memory — that compiles rules and context
into a plan before execution and executes that plan with verifiable outcomes.

> **Status: early development.** The design is written down in [`docs/`](docs/), currently in
> Chinese. Two packages exist so far: `@ifer-ai/config` and `@ifer-ai/logger`; both are
> private to the workspace and not published to npm yet. The runtime, memory, roadmap and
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

One YAML file behind a six-method surface. Failures are stable codes, never prose.

```ts
import { createConfig } from '@ifer-ai/config'

const config = createConfig({ file: '.ifer/config.yaml' })

const result = config.get<string>('llm.model')
if (result.success) {
  console.log(result.data)
}

config.write('llm.model', 'deepseek-chat')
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