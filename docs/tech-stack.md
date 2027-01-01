# 技术方案

> [总体架构](./architecture.md) §9 的展开。本文每条结论都标明是**实测**、**查证**还是**推断**。
> 环境基准：Node v26.2.0 / pnpm 11.5.0（本机实测）。

## 0. 结论

**TypeScript + Node（ESM）+ Cordis（取自 npm，锁精确版本）+ pnpm workspace。**

一句话理由：Cordis 本身就是 TS + ESM，用 Node 是**顺着它的形状走**，而不是另造一套；而 Node 26 已经自带两个我们以为要花大价钱去买的能力——**原生 TS 运行**和**权限沙箱**。

## 1. 语言与运行时：TS + Node

### 为什么不选别的

| 方案 | 为什么不选 |
|---|---|
| **Rust**（Codex 的做法） | 与「Agent 开发成本可控」直接冲突；记忆、路线图、装配器全是数据密集逻辑，不是性能瓶颈所在 |
| **Bun**（Claude Code 的做法） | 它的主要优势是打包成单文件二进制，那是**分发形态**的收益；我们用 Cordis（Node 生态）就要付兼容性代价，不划算 |
| **纯 JS** | 丢掉类型层。这套设计的核心资产是一堆契约（`done_when`、`applies`、`produces/consumes`），没有类型就没有编译期校验 |
| **Python** | Cordis 是 TS；要么不用 Cordis，要么重造插件框架 |

### 实测：Node 26 能直接跑 TS

```
$ node /tmp/t.ts          → ts ok 1
```

`--experimental-strip-types` 在 Node 26 上**默认开启**。这意味着：

- 开发期**不需要构建步骤**：改完代码直接 `node src/index.ts`
- 构建只在发布时做一次（可选）
- `tsc --noEmit` 单独负责类型检查

**这是净赚的一次简化**：没有 watch、没有 ts-node、没有 sourcemap 错位。

### 但有个硬约束：只能用可擦除语法

strip-only 模式**不支持** `enum`、`namespace`、构造函数参数属性。实测报错：

```
$ node /tmp/e.ts   → ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX: TypeScript enum is not supported in strip-only mode
$ node /tmp/p.ts   → ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX: TypeScript parameter property is not supported
```

这条约束值得**当好事**看：它逼着我们用 DSH 那套 **`…Map → derived-union`** 模式——判别标签的接口 map，联合类型由 `keyof` 派生，扩展靠声明合并。我们的 `done_when`、`kind`、`status` 全是这个形状，正好合适。

不像约束、更像**风格选择提前被钉死**：不许用 enum，用 `as const` 对象 + 联合类型。

## 2. 插件框架：Cordis 取自 npm

### 查证：它是可用的独立框架

```
cordis@4.0.0-rc.14   MIT   type: module
repo: github.com/cordiverse/cordis   author: Shigma
deps: cosmokit ^1.8.1, @standard-schema/spec ^1.1.0    unpacked 79KB
```

不是 DSH 私货，是 Koishi 作者维护的独立项目。这印证了之前那条判断：**用 Cordis 是站在比 DSH 更高的位置**，DSH 只是我们的参考实现。

### 查证：DSH 没有依赖 npm 的 cordis，而是 vendor 了它

`/home/7c/deepseek-harness/vendor/README.md`：

| 目录 | 上游 | 版本 |
|---|---|---|
| `cordis/` | `cordis` | 4.0.0-rc.12 |
| `loader/` `include/` `group/` `hmr/` `http/` … | `@cordisjs/plugin-*` | 各自版本 |

它们的原话：*copied into this monorepo instead of being depended on via npm, so that the harness fully owns its framework layer (auditable, patchable, pinned)*。

### 关键发现：DSH 对 cordis 打了 18 个补丁，但**几乎都不是我们需要的**

`vendor/README.md` 的 Patch 日志（P1–P18）按主题归类：

| 补丁 | 涉及 | 我们要不要 |
|---|---|---|
| P2 核心 fiber 生命周期硬化（三处重入式卸载缺口） | cordis core | **可能相关**——我们也会用 effect 卸载 |
| P1 / P4 / P5 / P6 HMR、Include、YAML 方言 | `hmr` `include` | **不需要**——不做 profile 分层与用户装插件 |
| P7 / P8 / P9 / P10 / P11 / P12 / P13 Loader 配置访问、volatile、模块身份、条目 id | `loader` | **不需要**——我们的装配清单是构建期静态的 |
| P14 / P15 / P16 / P17 / P18 HTTP（multipart、abort、WebSocket、pin） | `@cordisjs/http` | **不需要**——我们直接用原生 `fetch` |

也就是说：**DSH 那 18 个补丁，绝大多数是在为「用户装插件」这套能力付代价**——而那一层我们已经明确不做了（能力面冻结、不做插件市场、装配清单静态）。

只有 P2（core 的生命周期硬化）可能落在我们身上。它是「重入式卸载缺口」的修复：当一个插件的 setup 里又触发卸载时，清理可能逃逸。**我们的装配是启动时一次性完成、运行期不做热插拔**，踩中的概率低；但开发期如果做热重载，就可能撞上。

结论：**先用 npm 版 cordis，锁精确版本（不用 `^`）。** 真撞上 P2 那类问题再考虑：

- 轻量做法：在插件里绕开这段模式（避免在 setup 内触发卸载）
- 重做法：只 vendored `cordis` 一个包，继承 P2（`vendor/cordis` 是 MIT + P2 有完整描述，可以照做）

推翻条件就写在这里：**如果开发期热重载撞到卸载逃逸，且无法用插件写法规避，就把 `cordis` 单包 vendor 进来并带上 P2。**

## 3. 沙箱：用 Node 26 自带的权限模型

这条是本次选型里最意外的一件——我们本来准备照 DSH 的路子去找 landlock / bubblewrap。

### 实测：`--permission` 真的在拦

```
$ node --permission -e "writeFileSync('/tmp/x','a')"
  → Error: Access to this API has been restricted. Use --allow-fs-write to manage permissions.

$ node --permission --allow-fs-write=/tmp -e "writeFileSync('/tmp/x2','a')"
  → write ok

$ node --permission -e "fetch('http://127.0.0.1:3000')"
  → net blocked: fetch failed
```

`node --help` 里可用的授权：`--allow-fs-read`、`--allow-fs-write`、`--allow-child-process`、`--allow-net`、`--allow-worker`、`--allow-addons`、`--allow-inspector`、`--allow-ffi`、`--allow-wasi`。

### 这比 DSH 的沙箱强在哪

DSH 自己的认知记录（本项目记忆 `dsh 权限模型`）写着：**网络与进程可见性从来不在沙箱词表里——网络任何时候都不受沙箱限制**。

Node 权限模型**默认拦网络**。对我们的场景这是净收益：模型用工具时最危险的其实是外发数据，而不是写文件。

### 用法：工具在子进程里跑

```
harness 主进程（完整权限，负责调度）
   └─ 工具子进程  node --permission --allow-fs-read=... --allow-fs-write=... [--allow-child-process] [--allow-net]
```

每个节点的工具集不同，所以各自的进程权限也不同——这正好和「节点内工具集在节点开始时定死」那条对上：**权限跟着节点走，不是跟着进程走。**

### 两条要说清的局限

1. **它是同进程内的 API 级拦截，不是 OS 级隔离。** 对模型指挥工具的误用足够；对恶意 native 代码不够。后者 v1 不做。
2. **它拦不住已经拿到文件描述符的路径**——所以每次启动子进程时按节点的写根重新给定，不要复用长期存活的进程。

## 4. 其余选型

| 项 | 选择 | 备注 |
|---|---|---|
| 模块格式 | **ESM only** | cordis 是 ESM，不搞双格式 |
| 包管理 | **pnpm workspace** | 本机 pnpm 11.5.0 可用，store 可写；与 DSH 同构 |
| 运行时文件 | **`node` 直跑 TS**；`tsc --noEmit` 查类型；发布时才 `dist` | 见 §1 |
| 结构校验 | **手写校验器**，返回结构化 issues | 路线图的九条校验大多是**跨字段/跨节点**的（`consumes ∈ 上游 produces`），zod 的 `refine` 也只能全文档一把梭；手写更准、报错更具体、零依赖。字段形状检查多了再考虑引入 |
| 模型调用 | **原生 `fetch` + 手写 SSE 解析** | 不引 provider SDK；流式与重试语义要自己捏，引 SDK 反而要绕开它的重试 |
| 记录存储 | **`.md` + frontmatter（`yaml` 库解析）** | frontmatter 需要数组/映射，手写解析不值得；`yaml` 是标准选择 |
| 事件日志 | **JSONL 平文本**（v1 不压缩） | DSH 用 `session.vN.jsonl.zstd`；我们先不上 zstd，等体积成问题再说 |
| 测试 | **vitest** | ESM 原生、快；与 DSH 同构 |
| 类型检查 | `tsc --noEmit`（严格模式） | strip-only 不做类型检查，这一步不能省 |
| UI | 后置；届时 **React + Vite** | 等用户设计稿 |

## 4.1 monorepo：pnpm workspace 已跑通（实测）

工作区已搭好，四个实测结论：

1. **跨包直接 import TS，不需要构建。** 包的 `exports` 指向 `./src/index.ts`，Node 26 原生 strip-types 直接吃——这条最初在 `protocol` 与 `host/runtime` 两个骨架上实测过（那两个骨架已随 2026-12 的结构重建删除）。
2. **类型检查也认这条路径。** `tsc`（nodenext）通过 `exports` 解析到 `.ts`，靠 `allowImportingTsExtensions: true` + `noEmit`。实测零错误。
3. **`erasableSyntaxOnly` 把约束交给编译器。** 它是 TS 的开关，不是纪律——写 `enum` 直接报 `TS1294: This syntax is not allowed when 'erasableSyntaxOnly' is enabled`。这正是 strip-only 需要的：**不许用的语法在类型检查阶段就拦住，而不是等到运行时炸。**
4. **pnpm 11 不再自动跑构建脚本。** 装完会报 `ERR_PNPM_IGNORED_BUILDS: esbuild`，必须 `pnpm approve-builds --all` 放行（vitest 依赖 esbuild 的原生二进制）。

工作区配置的两个要点：

- **`catalog:` 集中版本**（`pnpm-workspace.yaml` 的 `catalog:` 段）。各包只写 `"catalog:"`，避免同一个依赖在不同包里漂成不同版本。
- **`onlyBuiltDependencies`**：显式列出允许跑构建脚本的包（目前只有 `esbuild`）。

### 当前九个包（2026-12）

```
packages/
  config/              `@ifer-ai/config` —— YAML 配置的读取、写入与校验
  logger/              `@ifer-ai/logger` —— 消息输出
  llm/                 `@ifer-ai/llm` —— OpenAI 兼容与 Claude Messages 协议的流式对话、tool_call 解析与保守 tokenizer
  command/             `@ifer-ai/command` —— 工作区内的 read_file / write_file / bash 工具
  context/             `@ifer-ai/context` —— 最小确定性 context 装配与预算校验（instructions / history / candidates / validate）
  memory/              `@ifer-ai/memory` —— 文件化 memory tree（ls/read/search/route/tools/write/update/split）
  skills/              `@ifer-ai/skills` —— 内置 skill / rules 的只读目录与加载
  memory-pipeline/     `@ifer-ai/memory-pipeline` —— memory-curator 工具调用记忆管道（LLM + memory store tools）
  runtime/             `@ifer-ai/runtime` —— 无 UI 的机械 loop、tool registry、tool dispatch 与 session event log
  harness/             `@ifer-ai/harness` —— 最小 harness 层（instructions + allowed toolsets + 可选 session turn 生命周期 + memory curation + route candidates）
```

根包 `@ifer-ai/workspace` 仅负责 monorepo workspace 管理。

最初的 `protocol` / `host/runtime` 骨架已随 2026-12 的结构重建删除。当前 `config` 依赖 `yaml` 与 `@ifer-ai/logger` 的类型；`llm` 依赖 `@ifer-ai/config` 与 `@ifer-ai/logger` 的类型；`command` 依赖 `@ifer-ai/logger` 的类型；`memory`、`skills` 依赖 `yaml` 与 `@ifer-ai/logger` 的类型（logger 类型为 `import type`，运行时擦除）；`memory-pipeline` 依赖 `@ifer-ai/memory`、`@ifer-ai/skills`、`@ifer-ai/llm` 与 logger 类型；`logger` 无依赖；`runtime` 依赖 `@ifer-ai/llm` 与 logger 类型；`@ifer-ai/context` 依赖 `@ifer-ai/llm` 与 `@ifer-ai/memory`；`@ifer-ai/harness` 依赖 `@ifer-ai/context`、`@ifer-ai/runtime`、`@ifer-ai/llm`、`@ifer-ai/memory` 与 `@ifer-ai/memory-pipeline`（测试使用 `@ifer-ai/skills`）；根 workspace `@ifer-ai/workspace` 无运行时依赖；全量 host/roadmap 还没有代码；最小 runtime loop、session/event log、tool registry、context 装配/校验与 harness 已有。

## 5. 依赖预算

意图是**极少**。起手需要：

```
cordis          插件框架（尚未接入）
yaml            YAML 解析（config 使用）
（dev）typescript vitest @types/node
（dev）husky @commitlint/cli @commitlint/config-conventional   git 钩子与提交信息检查
```

其余一律用 Node 内置：`node:fs`、`node:child_process`、`node:zlib`、`fetch`、`node:crypto`、`node:test`（备选）。

**不引入**：ORM、HTTP 框架、DI 容器、日志库、schema 库、provider SDK。这些每一个都会把别人的契约带进来——和我们「抄形状不抄包」的立场一致。

## 6. 风险与推翻条件

| 风险 | 信号 | 推翻方式 |
|---|---|---|
| Cordis 的 rc 版本有破坏性变更 | 升级时 API 变 | 锁精确版本，升级时按 vendor 日志逐条核对；必要时单包 vendor |
| P2 类核心生命周期缺口 | 热重载时卸载逃逸 | 先改插件写法；不行就 vendor `cordis` 带上 P2 |
| 无构建步骤带来类型/运行时不一致 | 类型通过但运行时崩 | 类型检查进 CI（`tsc --noEmit` 必跑）；关键边界加手写校验器 |
| Node 权限模型不足以隔离 | 工具能绕过 | 升级到 OS 级（Linux landlock / bubblewrap），DSH 已有可参考实现 |
| 手写校验器发散 | 校验逻辑散在各处 | 收敛到 memory 的 schema/路径/格式校验（已实现）与未来的 roadmap/schema，统一 issue 形状 |

## 7. 一句话验收

- `node packages/core/loop/src/index.ts` 能直接起来，不需要先 `build`
- `tsc --noEmit` 在严格模式下通过
- 一个工具子进程在 `--permission` 下写工作区外文件 → 被拒
- 一个工具子进程在 `--permission` 下外发网络 → 被拒
- 依赖树里除 `cordis` / `yaml` 之外没有引入别的运行时依赖（dev 依赖除外）
