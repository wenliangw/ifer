# 记忆 schema

> **状态：已实现（2026-12）。** 本文描述当前 `@ifer-ai/memory` 的 file-backed memory tree、memory 工具层，以及 `@ifer-ai/memory-pipeline` 的 tool-calling curator 契约。
>
> 旧版 v0 的 `id / scope / project`、结构型路线图记忆、任务上下文和执行事件日志不属于当前 memory schema；相关部分是未来运行时与路线图的目标设计，见 [路线图 schema](./roadmap-schema.md)。当前 `@ifer-ai/memory` 不保存 roadmap、task context 或 event log。

## 1. 模型

- **文件即真相。** 一个 memory leaf 是一个 Markdown 文件；frontmatter 存结构，body 存散文。
- **路径即身份。** leaf 没有稳定 id：路径就是地址，`scenario` 和 `kind` 从路径派生。
- **文件夹是纯 scope 容器。** 文件夹没有摘要、索引、记录或 frontmatter；文件夹名就是描述。
- **没有 `project` / `features` / `records` 层。** 当前树只有 `scenarios/` 根。
- **没有 per-fact id、没有 `title`、没有 `pending` 确认态。**
- **成长即重构。** 一个 leaf 语义分叉时变成文件夹，旧 leaf 文件被删除，不保留为归档或 retired 文件。

## 2. 目录布局与路径

记忆根目录是一个已存在的绝对目录。`@ifer-ai/memory` 管理的树位于：

```text
<root>/
  scenarios/
    <scenario>/
      <kind>/
        [.../<area>/]
          <leaf>.md
```

- `scenario`、`kind`、每个 area 目录名和 leaf 文件名都必须是 slug：
  `^[a-z0-9]+(?:-[a-z0-9]+)*$`
- `kind` 必须是六个合法 kind 之一（见 §4）。
- 路径格式：

```text
scenarios/<scenario>/<kind>/[.../<area-folder>]/<leaf>.md
```

- 例：

```text
scenarios/code/taste/code-development-norms.md
scenarios/code/taste/code-development-norms/component-development-norms.md
```

- `list` 只扫描 `scenarios/` 下的 `.md` 文件；根目录中的其他内容不参与 memory tree。
- 不支持通过 `write` / `update` 重命名或移动 leaf；路径演化由 `split` 完成。
- 当前没有 memory-to-memory 路径引用系统；`split` 不会更新其他 leaf 中可能存在的旧路径文本。

## 3. 一个 leaf 的格式

frontmatter 字段（读取时必须存在 `created` / `updated`，其余字段有缺省值；见下表）：

```yaml
---
when:
  - when writing code
applies:
  scenarios: [code]
  nodes: [implement]
  tags: [style]
  enforcement: should
status: active
archive: false
author: agent
created: 2026-12-30T00:00:00.000Z
updated: 2026-12-30T00:00:00.000Z
revision: 1
source:
  thread: thread-1
  node: node-1
  evidence: task-entry-1
---
Use files for persistence.
```

`kind`、`scenario`、`path` 不在 frontmatter 中；它们由路径派生。禁止出现 `id`、`kind`、`title`、`scope`、`scenario`、`project` 这些字段。

| 字段 | 类型 | 默认 / 约束 | 说明 |
|---|---|---|---|
| `when` | `string[]` | 写时默认 `[]`；读时缺失为 `[]` | 自由文本“什么时候应该想起它”；允许空数组；不做语义校验 |
| `applies` | object | 默认 `{}` | 机器筛选条件；仅允许 `scenarios` / `nodes` / `tags` / `enforcement` 四个键 |
| `applies.scenarios` | `string[]` | 可选；可为空 | 可路由场景的提示；路径的 `scenario` 仍然是主范围；若填写，路由要求包含当前 scenario |
| `applies.nodes` | `string[]` | 可选 | 节点 kind 词表；用于 node-stage 匹配 |
| `applies.tags` | `string[]` | 可选 | 与节点的 tags 求交集 |
| `applies.enforcement` | `must` \| `should` \| `info` | 缺省视为 `info` | 路由优先级和强制等级 |
| `status` | `active` \| `superseded` \| `retired` | 默认 `active` | `route` 只取 `active` |
| `archive` | boolean | 默认 `false` | `route` 只取非归档 leaf；`search`/`list` 默认不排除归档，除非用 `statuses` 过滤 |
| `author` | `user` \| `agent` | 读取缺失时 `user`；`Memory.write` 新建时缺省 `agent` | `update` / `split` 会保留原值，除非在输入中显式覆盖 |
| `created` | string | 读取时必须存在；store 写入时填当前时间 | 创建时间；`update` 保留；`split` 的子 leaf 继承父级 `created` |
| `updated` | string | 读取时必须存在；store 写入时填当前时间 | 最后更新时间；`update` / `split` 子 leaf 设置为当前时间 |
| `revision` | integer ≥ 1 | 读取缺失时 `1`；新建为 `1` | `update` 递增；`split` 子 leaf 从 `1` 开始 |
| `supersedes` | string | 可选 | 仅作为字段保存；当前不维护取代链、不检查环，也不由 `route` 解释 |
| `source` | object | 可选 | `thread` / `node` / `evidence` 都是可选字符串；store 不强制；pipeline 要求输入至少有一个非空锚点，并在新 leaf 上附加 |
| `extra` | object | 只读派生字段 | 未知的 top-level 字段被保留为 `extra`，并在重写时继续序列化；不是 frontmatter 内置字段 |

- `body` 是 Markdown 文本；`MemoryWriteInput` 中 `body` 必填，内容不校验。
- 读路径上 frontmatter 缺失、不是 mapping、字段类型不合法或包含路径派生字段时，该 leaf 为非法记录。
- 未知 top-level 字段不是错误：它们进入 `MemoryLeaf.extra` 并原样保留。
- `source` 的任一子字段必须是字符串；空字符串会被读取校验拒绝（非法记录）。工具层同样拒绝空字符串。

## 4. Kind、status、author、enforcement

### 4.1 Kind

| kind | 内容 |
|---|---|
| `wiki` | 事实、结构和约束（事实型内容） |
| `decision` | 为什么这样选、取舍与被放弃的方案 |
| `taste` | 被产物或用户认可的做法、偏好 |
| `correction` | 代价明确的错误与修正 |
| `tool` | 可复用的判断步骤、流程或工具知识 |
| `convention` | 约束行为的规则；不解释为什么 |

- `cognition` 已废弃，事实用 `wiki`。
- 语义上“选哪个 kind、什么内容值得记、何时 update/split”由 `@ifer-ai/skills` 的 `memory-curator` skill 与规则定义；memory schema 只校验结构和枚举。

### 4.2 Status / author / enforcement

- `status`：`active` / `superseded` / `retired`。
- `author`：`user` / `agent`。
- `enforcement`：`must` / `should` / `info`。
- 没有 `pending` 状态，也没有“等待用户确认”的写入态。
- 当前 memory 包没有自动把旧叶子置为 `superseded` 或 `retired` 的操作；这些值由 `write` / `update` 输入或用户编辑提供。

## 5. 操作 API

创建：

```ts
const memory = createMemory({ root: '/absolute/path/to/memory-root' })
```

`Memory` 的方法：

| 方法 | 行为 |
|---|---|
| `read(path)` | 读取一个 leaf；返回 `MemoryLeaf`（含 `body`、`fingerprint`）；失败返回 `MEMORY_NOT_FOUND` / `MEMORY_INVALID_PATH` / `MEMORY_INVALID_RECORD` 等 |
| `list(prefix?)` | 递归列出 `prefix` 下的所有合法 leaf；省略时从 `scenarios/` 开始；结果按 path 排序；非法 leaf 不进入结果 |
| `ls(path?)` | 只列当前目录的直接子文件夹和 leaf 摘要，不返回 body；省略 path 时为 `scenarios`；leaf 摘要包含 `path/name/kind/status/archive`；缺失目录返回空结果 |
| `check()` | 返回 `MemoryIssue[]`；检查非法路径和非法 leaf 文件；不抛异常 |
| `search(query, options)` | 在指定 `scenario` 与可选 `prefix` 内做 literal 搜索；详见 §6.1 |
| `route(input)` | 按 `scenario` + 节点 kind/tags 做确定性路由；详见 §6.2 |
| `write(path, input)` | 创建新 leaf；自动创建缺失父目录；目标已存在返回 `MEMORY_ALREADY_EXISTS`；返回带 fingerprint 的 leaf |
| `update(path, input, { expectedFingerprint })` | 按 fingerprint 乐观锁更新已有 leaf；省略字段保留；旧 fingerprint 不匹配返回 `MEMORY_CONFLICT`；`updated` 更新、`revision + 1`；保留 `created` / `author` / `extra`（显式 patch 的字段除外） |
| `split(path, children, { expectedFingerprint })` | 将 leaf 演化成文件夹；至少两个 children；旧 leaf 文件删除；详见 §6.3 |

`MemoryResult<T>` 的形状：

```ts
type MemoryResult<T> =
  | { success: true; data: T; code: MemoryCode; logType: 'info' }
  | { success: false; data: null; code: MemoryCode; logType: 'error'; reason?: string }
```

### 5.1 `ls` 与 `list` 的区别

- `ls(path?)` 是目录导航：只返回当前目录的直接子文件夹和 leaf 摘要，不读取/返回正文。
- `list(prefix?)` 是编程接口：返回子树中所有合法 leaf 的完整记录（含正文、frontmatter、fingerprint）。
- 模型工具只暴露 `memory_ls`，不暴露 `memory_list`。

### 5.2 `write` / `update` / `split` 的存储行为

- `write` 新建 leaf；输入字段来自 `MemoryWriteInput`：`when?`、`applies?`、`status?`、`archive?`、`author?`、`supersedes?`、`source?`、`body`。未提供的字段使用默认值；`author` 默认 `agent`。
- `update` 接受 `Partial<MemoryWriteInput>`（不含 `created`、`updated`、`revision`、`fingerprint`）；传入字段替换，省略字段保留；`updated` 总是当前时间，`revision` 加一。显式传入 `status` / `archive` / `author` / `source` 可以改变对应字段；`extra` 保留。
- `split` 的每个 child 是 `{ slug, input: MemoryWriteInput }`；`input.body` 必填。child 未提供 `when` / `applies` / `status` / `archive` / `author` / `source` / `supersedes` 时继承父 leaf；`created` 继承父 leaf，`updated` 为当前时间，`revision` 为 `1`，`extra` 继承父 leaf。父 leaf 文件最终被删除。
- `split` 失败时会清理已创建的临时文件夹；旧的 leaf 不应变成半拆分状态。
- 所有写入都是 temp file + rename 的原子写；`fingerprint` 是序列化后完整文件内容的 SHA-256。
- `expectedFingerprint` 必须来自最近一次 `read`；用户手改后旧 fingerprint 不匹配会失败，不会覆盖用户编辑。

## 6. 检索与路由

### 6.1 `search`

`search(query, options)` 是 literal 搜索，不做语义匹配：

- `query` 必须非空；
- `scenario` 必填，`prefix` 可选（`prefix` 必须位于该 scenario 下）；
- 搜索文本：路径描述（去掉 `scenarios/<scenario>/<kind>/` 前缀和 `.md` 后的 area/leaf slug）、`body`、`when`；
- `kinds`、`statuses` 可选过滤；
- 默认大小写不敏感；`caseSensitive: true` 可切换；
- 结果按 path 排序；`limit` 是排序后的截断；
- 默认不排除 `retired` / `archived` leaf，除非用 `statuses` 过滤；需要只取 active 时请显式传 `statuses: ['active']`。

### 6.2 `route`

`route({ scenario, prefix?, node: { kind, tags? } })`：

1. 只考虑 `status === 'active'` 且 `archive === false` 的 leaf；
2. 只考虑 `routable` leaf：`applies` 至少含有 `scenarios` / `nodes` / `tags` 中一项；
3. 路径的 `scenario` 必须等于输入 `scenario`；若 `applies.scenarios` 非空，也必须包含输入 `scenario`；
4. node-stage 匹配：
   - `must`：总是匹配；
   - `should` / `info`：`applies.nodes` 包含 `node.kind`，或 `applies.tags` 与 `node.tags` 有交集；
5. 排序：`must` → `should` → `info`，同级按 `updated` 倒序，再按 path 字典序；
6. 只读取指定的 scenario/prefix 范围，不扫描全库。

当前 `route` 只返回匹配的 leaf 列表；`@ifer-ai/harness.routeMemory` 已把它作为候选内容提供给 context 层。`route` 与 `routeMemory` 都**不做**预算裁剪、manifest 输出或规划/执行两段装配；这些属于 context/未来 harness 的设计。

### 6.3 `split`

`split(path, children, { expectedFingerprint })`：

- target folder 必须不存在；`children` 至少两个，slug 合法且唯一；
- 父 leaf 必须存在且 fingerprint 匹配；
- 旧 leaf 文件删除，旧路径失效；不保留 retired/archive/supersedes 副本；
- 新路径：`<parent stem>/<child slug>.md`；
- 子 leaf 使用 §5.2 的继承规则。

## 7. Memory 工具层

`createMemoryToolset` 把 memory 操作暴露为 LLM tool-call 定义：

```ts
const toolset = createMemoryToolset({
  memory,
  scenario: 'code',
  prefix?,        // 可选，进一步缩小范围
  source?,        // allowWrite: true 时必填
  allowWrite?,    // 默认 false
})

toolset.definitions() // JSON Schema 工具定义
await toolset.execute('memory_ls', '{"path":"scenarios/code/taste"}')
```

工具集在创建时绑定 `scenario` 和可选 `prefix`；工具不能访问 scope 之外的路径；`allowWrite` 为 false 时只暴露读工具。

| 工具 | 参数 | 说明 |
|---|---|---|
| `memory_ls` | `{ path? }` | 目录概览，返回文件夹和 leaf 摘要；省略 path 时使用 tool scope |
| `memory_read` | `{ path }` | 读取 leaf，返回正文和 fingerprint |
| `memory_search` | `{ query, kinds?, statuses?, caseSensitive?, limit? }` | 在当前 scope 内搜索 |
| `memory_write` | `{ path, input: { when?, applies?, body, supersedes? } }` | 创建新 leaf；`body` 必填 |
| `memory_update` | `{ path, expectedFingerprint, patch: { when?, applies?, body?, supersedes? } }` | 更新已有 leaf |
| `memory_split` | `{ path, expectedFingerprint, children: [{ slug, input }] }` | 拆分叶子 |

工具层的额外约束：

- 写入类工具的参数不接受 `source`、`author`、`status`、`archive`、`created`、`updated`、`revision` 等 store 元数据；`memory_search` 的 `statuses` 只是过滤参数；`source` 由工具层在 `memory_write` 时注入；
- `memory_update` 保留现有 provenance；`memory_split` 的子 leaf 继承父 metadata，除非工具输入允许的字段覆盖；
- 参数错误和 memory 操作失败都以 `MemoryResult` 返回，模型可以读取 `code` / `reason` 后重试或改变操作；
- `memory_write` 的 `supersedes` 是允许的内容字段；`status` / `archive` 不能通过工具直接设置；
- 工具集绑定当前 `source`；`source` 至少需要一个 `thread` / `node` / `evidence` 非空锚点（pipeline 输入校验）；模型不能伪造 source；
- `MEMORY_READ_TOOL_NAMES`、`MEMORY_WRITE_TOOL_NAMES`、`MEMORY_TOOL_NAMES`、`MEMORY_TOOL_DEFINITIONS` 从 memory 包根入口导出。

当前没有 harness 级全局工具目录；`@ifer-ai/runtime` 在每次 run 时根据传入 toolsets 创建 flat tool registry 并分发 tool-call，`@ifer-ai/harness` 目前只做 instructions + toolsets 的最小编排。memory-pipeline 在每次 `process` 时自行创建 scoped toolset，把 `definitions()` 放进 LLM 请求并处理返回的 tool-call。普通 Agent 可以把只读 memory toolset 传入 runtime/harness 使用；write tools 仍留给 memory-pipeline/curator。

## 8. Memory pipeline

```ts
const pipeline = createMemoryPipeline({ memory, skills, llm })
await pipeline.process({
  scenario: 'code',
  candidate: '...',
  source: { thread, node, evidence },
})
```

- `skills` 默认读取内置 `memory-curator`；pipeline 加载 `SKILL.md` 和 `rules/{writing,evolution,examples}.md`。
- pipeline 创建一个 `allowWrite: true`、绑定 `scenario` + 输入 `source` 的 toolset，然后把 reading/writing/evolution/examples 规则和工具定义交给模型。
- 模型按 `memory_ls` → `memory_read` / `memory_search` 导航；随后最多调用一次 `memory_write` / `memory_update` / `memory_split`；结束时必须以纯文本返回原因。
- tool-call 结果以 `{ role: 'tool', toolCallId, content: JSON.stringify(MemoryResult) }` 回填，再进入下一轮模型调用。
- 最多 12 个模型 step；一次 run 只允许一个成功的 mutation；之后再来 mutation 工具调用会收到失败结果而不是执行。
- 没有 mutation = `skip`；outcome 为 `{ action, reason, leaves }`。
- 输入 `source` 必须至少含一个非空 `thread` / `node` / `evidence` 锚点。
- 旧的 draft → plan 两阶段 JSON 流程已删除；当前不存在 `MemoryDraft` / `MemoryPlan` / `MemoryLocalTree` / `parseDraft` / `parsePlan` 这些公开 API。

pipeline 错误码：

| code | 含义 |
|---|---|
| `MEMORY_PIPELINE_SUCCESS` | 成功（包括 skip） |
| `MEMORY_PIPELINE_INVALID_INPUT` | scenario / candidate / source 缺失或非法 |
| `MEMORY_PIPELINE_SKILL_FAILED` | skill 或规则加载失败 |
| `MEMORY_PIPELINE_LLM_FAILED` | 模型流失败、最终没有文本，或超过 tool-loop 步数上限 |
| `MEMORY_PIPELINE_MEMORY_FAILED` | memory 工具执行意外抛错 |

pipeline 当前可由 `@ifer-ai/harness` 的显式 `curateMemory` 消费：传入显式 candidate 和 completed session turn 后，由 harness 构造 `source.thread` / `source.evidence` 再调用 pipeline；没有 nodeId，也没有 record/roadmap/task context 语义。真实 DeepSeek E2E 已做临时验证，尚未固化为 opt-in 测试。

## 9. 错误码

memory 公共错误码：

| code | 含义 |
|---|---|
| `MEMORY_SUCCESS` | 成功 |
| `MEMORY_INVALID_PATH` | leaf / 目录 / prefix 路径不合法 |
| `MEMORY_INVALID_INPUT` | 写入、搜索、路由或工具参数非法 |
| `MEMORY_INVALID_RECORD` | leaf 文件存在但 frontmatter/路径派生字段非法 |
| `MEMORY_NOT_FOUND` | leaf 不存在 |
| `MEMORY_ALREADY_EXISTS` | 目标 leaf / split folder 已存在 |
| `MEMORY_CONFLICT` | `expectedFingerprint` 与当前文件不匹配 |
| `MEMORY_READ_FAILED` | 文件或目录读取失败 |
| `MEMORY_WRITE_FAILED` | 写入失败 |

## 10. 当前边界与未实现项

已实现：

- file-backed memory tree、路径身份、frontmatter 校验、原子写、fingerprint 乐观锁；
- `ls` / `read` / `list` / `check` / `search` / `route` / `write` / `update` / `split`；
- scope-bound memory tools（只读 / 读写）、JSON Schema、参数校验与 source 注入；
- memory-pipeline tool-calling curator loop 与内置 `memory-curator` skill/rules；
- runtime 的最小 session/event log（append-only JSONL、session/turn/step/tool 事件、`messages()` / `steps()` 投影）；
- harness 的显式 memory curation（`curateMemory`：completed session turn source + 显式 candidate → memory-pipeline）；
- harness 的 route 候选输出（`routeMemory({ node, prefix? })` → `memory.route` 的候选 leaf；不注入、不预算、不写 manifest）。

未实现：

- 完整 harness/runtime（sandbox、transport、sub-agent、record 节点）与全局/节点级工具注册；当前有 runtime 的 per-run tool registry、最小 session/event log、`@ifer-ai/harness` 的最小编排层与显式 memory curation；
- record 节点、任务上下文、结构化 roadmap 记忆；
- 自动化测试仍使用 scripted model；2026-12-30 已用真实 DeepSeek 完成临时 E2E 验证（纯文本 streaming、harness + read-only memory tools、memory-pipeline write），但尚未固化为可重复的 opt-in integration test；
- 用户自定义 skill 的来源、编辑、安装；
- memory-to-memory 路径引用的自动更新；
- 路由预算、manifest 裁剪、装配日志；
- MCP、embeddings、SQLite、后台 consolidation、pending/approval 状态。

旧的 v0 设计（`id` / `scope` / `project`、`record` 型存储、路线图参与路由、任务上下文注入）已从当前 memory schema 移除。路线图与运行时仍作为未来目标保留在 [路线图 schema](./roadmap-schema.md) 和 [运行时与前端分离](./runtime-and-ui.md)。
