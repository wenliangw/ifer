# 记忆 schema v0

> **Status: legacy v0 design.** The current architecture is a file-backed memory tree: a leaf is a Markdown file at `scenarios/<scenario>/<kind>/<area...>.md`, the path is the identity, and scenario/kind are derived from it. This document still describes the older per-record `id/scope/project` model and is pending a rewrite.

> 新 harness 记忆基座的第一份设计。
> 上游：mesync 的现行记忆流程（`/home/7c/mesync-core`）。
> 本文定「存什么、怎么找、怎么被用上」，不定装配器实现。

## 0. 它必须同时满足七件事

| # | 需求 | 来源 |
|---|---|---|
| 1 | 规则按场景筛、按节点选，不全量注入 | 规则编排 |
| 2 | 路线图节点能引用记忆，反向能查「谁用过」 | 先想后做 |
| 3 | 点亮失败能追回具体节点与证据，长成纠错记忆 | 点亮机制 |
| 4 | 用户与 Agent 能同时维护，用户编辑是权威 | 共同维护 |
| 5 | 注入的东西能回放（模型可见即已记录） | 可追溯 |
| 6 | 不重蹈 mesync 已知的重复 / 腐烂问题 | 未决设计.md |
| 7 | **路线图长期留存，可被归档、可被检索** | 本文件 §3 |

## 1. 三条基调（已定）

1. **文件即真相。** 一条记录一个文件，frontmatter 放结构，正文是散文（结构型记录除外，见 §2）。git 可同步，用户可用编辑器直接改，Web UI 直读。执行事件另存 append-only 日志，两边用 `id` 关联。
2. **`when` 与 `applies` 分开。** `when` 是自由文本「情形」，人读、也是将来联想的燃料；`applies` 是机器筛选条件。
3. **`enforcement` 三档。** `must / should / info`，决定它能不能被硬校验。

## 2. 两类记录：散文型与结构型

**校验跟随消费方，而不是跟随 kind。**

| 记录类型 | 谁读它 | 是否校验 |
|---|---|---|
| 散文型（cognition / decision / taste / correction / tool / convention） | 只有模型读 | **校验最小信封**（frontmatter 的字段类型/枚举/必填/路径安全）；正文不校验，判断仍归 Agent |
| 结构型（roadmap） | **代码要执行它**（验收标准要被求值、点亮要被判定） | **必须校验** |

这是对 mesync「不做字段校验」的一条修正：它成立的前提是“没有代码依赖字段内容”。路线图打破了这个前提——`done_when` 会被 harness 拿去跑，格式错了就是把错误当验收。散文记录也至少要校验用于存储与路由的**最小信封**：路由要读 `id/kind/scope/status/applies` 等字段，字段坏了就找不回来；正文和判断仍不校验。

### 2.1 散文型记录

```yaml
---
id: mem_7f3a9c12e0d4          # 稳定标识，生成一次，永不随标题变
kind: decision                # cognition | decision | taste | correction | tool | convention
scope: project                # scenario | project
scenario: code
project: harness

title: 基座选型：新仓库 + Cordis 自研   # 可改，不作地址

when:                         # 情形：自由文本，数组，可空
  - 在决定是否复用某个现成框架或包时
  - 开始一个新仓库、要定技术底座时

applies:                      # 筛选：机器读，全部可空
  scenarios: [code]           # 空 = 所有场景
  nodes: [planning]           # 节点 kind 词表，空 = 不按节点筛
  tags: [architecture, dependency]
  enforcement: should         # must | should | info

status: active                # active | superseded | retired
archive: false                # 用户手动归档，归档后不进默认视图、不参与路由
author: agent                 # user | agent
created: 2026-12-06T07:02:41Z
updated: 2026-12-06T15:47:00Z
revision: 2
supersedes: mem_5c81a3b7f0d2  # 可选：指向被这条替换的记录

source:                       # 出处：它凭什么成立
  thread: <会话 id>
  node: <路线图节点 id>
  evidence: <命令输出 / diff / 用户确认 的引用>
---

## 正文

散文。不校验正文内容和长度（注入时只取摘要）。
```

| 字段 | 治什么 |
|---|---|
| `id` | 标题即地址（mesync 靠标题当文件名，改标题引用就断） |
| `when` | 记录没有「情形」——重复认不出、联想无燃料 |
| `applies` | 规则无法按场景 / 节点筛选 |
| `status` | 用字段表达 active / superseded / retired；写入即事实，记错靠后续更正 |
| `archive` | 用户主动收纳，区分「过时」与「暂时不想让它进上下文」 |
| `revision` + `supersedes` | 写入没有「改」路径，同名加 `-2` |
| `source` | 记忆没有出处，追不回哪次执行 |
| `enforcement` | 「必须遵守」和「仅供参考」混在散文里 |

### 2.2 两种散文记忆，按被不被路由分

- **可路由记忆**：`applies` 至少填了一项 → 在节点装配时被选中。
- **档案记忆**：`applies` 全空 → 只在追溯、检索、UI 浏览时读到。

这不是缺陷，是分工。mesync 的「记录是档案，不在交付路径上」仍然成立——只是档案里的一部分可以升级成可路由。

### 2.3 `convention`：第六块散文记忆

前五块（认知 / 决策 / 品味 / 纠错 / 工具）回答「我理解到了什么」。`convention` 回答「**这里的规矩是什么**」。

**它和 `decision` 的边界**

| | decision | convention |
|---|---|---|
| 回答 | 为什么这么定（含被放弃的方案） | 这里的规矩是什么 |
| 时态 | 指向**过去**的判定 | 指向**未来**的约束 |
| 原因 | **必须有**（要推翻它需不需要先知道为什么） | 可以没有；写得出才写 |
| `enforcement` | 通常 `info` | 通常是 `must` 或 `should` |
| 典型 | 「选 Cordis 而不是 DSH 包，因为…」 | 「提交前必须跑 pnpm test」 |

判据一句话：**要推翻它，需不需要先知道它为什么这么定？** 需要 → `decision`；不需要，它就是规定 → `convention`。

**它和 `taste` 的边界**：`taste` 必须有「用户对某个产物的认可」作为来源；`convention` 可以来自团队规范、平台限制、行业惯例，也可以是 Agent 自己定的工作纪律——**不要求用户认可**。

**它和 `tool` 的边界**：`tool` 会动手（输入输出说得清的一步）；`convention` 只约束行为，不动手。

**为什么需要它**：五块里没有一块能干净地装「规范」。硬塞进 `decision` 会把「有取舍的判断」和「没得选的规矩」混成一种，而它们的生命周期完全不同——决策会过期，规范会长期有效。

`convention` 是**规则编排的主要对象**：规则编排里的「规则」，主要指 `kind: convention` 的记录。`decision` 也可以带 `applies` 参与路由，但它的默认角色是 `info` 级参考，不承担约束。

## 3. 路线图：结构型记忆

路线图不是用完即弃的执行中间态。它是**一次任务怎么走的完整记录**：节点、顺序、每步的验收标准、点亮证据、失败与 changelog。任务结束后它仍然有用——它是同类任务的下一次先例。

因此路线图和记忆共用同一套存储、同一套 `id` / `status` / `revision` / `supersedes`，但正文是结构化的。

```yaml
---
id: plan_8b2c4f0a91e3
kind: roadmap
scope: project
scenario: code
project: harness

title: 为新 harness 搭记忆基座
status: active                # planning | active | superseded | retired
outcome: null                 # completed | abandoned | null（执行中或未开始）
archive: false

when:                         # 同样是情形，供以后检索“以前遇到过类似任务”
  - 要给一个新系统设计持久化层
labels: [architecture, memory]  # 仅供浏览 / 筛选，不参与路由（见 §3.3）

created: 2026-12-06T15:30:00Z
updated: 2026-12-06T16:10:00Z
revision: 1
supersedes: null              # 重规划时指向被取代的旧图
nodes: [...]                  # 见下
---
```

### 节点（Node）

```yaml
- id: node_01
  kind: research             # 取自封闭词表，见 §6
  title: 读 mesync 现行记忆流程
  goal: 搞清 kind/scope/检索/注入各自怎么做的
  done_when:                 # 两种合法形态，见 §4
    type: exec
    command: pnpm test
    expect: exit 0
  status: lit                # pending | active | lit | failed
  uses: [mem_7f3a9c12e0d4]   # 这条节点注入了哪些记忆
  evidence:                  # 点亮证据，不可手改
    at: 2026-12-06T15:52:00Z
    output_ref: log/step-17
  changelog: []              # 执行期发现的问题，逐条追加
  needs_user_check: false
```

### 生命周期

```
planning ──提交／用户确认──> active ──全部节点点亮──> outcome=completed
                              │
                              ├── 放弃 ──────────> outcome=abandoned
                              └── 重规划 ────────> status=superseded（新记录 supersedes 指向它）
```

三条规则：

- **执行期不可变（针对内存快照，不是磁盘文件）。** 节点、验收标准、顺序在本次执行中不能改；有问题写进 `changelog`。变更的两条路径：用户暂停后改文件（同图 `revision + 1`，见路线图 schema §7.2）／Agent 发现计划错走重规划（新图 + supersede）。
- **重规划沿用已有机制**：不需要新工具，`memory_supersede` 就够了。旧图保留，与新图 diff 可算。
- **归档是用户的权利。** `archive: true` 后不进默认视图、不参与路由，但仍在库里可检索。区别于 `retired`（过时/被推翻）：归档只表示“用户不想它出现在眼前”。

### 3.3 路线图不参与路由

最初的设计是「归档的路线图作为规划先例被注入」，这条被否掉了：**路线图仅作为归档**。

理由：记忆的支撑已经由**记忆记录 + 规则编排**承担，而记忆是从**执行过程和结果**沉淀的，不是从任务本身。任务图重复出现的概率低、迁移价值不确定，把它塞进路由只会让第一段筛选变贵，并让路线图数量增长污染检索。

因此：

- 路线图**没有 `applies`**，不进 `memory_route` 的候选池，不占节点预算；
- `labels` 只用于 UI 浏览和筛选；
- 归档是纯收纳动作，没有隐性的路由语义。

### 3.4 情形必须在写入时带上

既然路线图不参与路由，mesync 那条「记录里没有情形」的问题就不能指望路线图来补。它必须由**记忆记录在写入时**携带：

- `when`：这次是什么情形
- `source.node` + `source.thread`：这条记忆是从哪个任务的哪个节点、哪次会话里长出来的

这就是「从执行过程与结果沉淀」的具体含义：**写入那一刻就要把过程锚点记下来**，而不是等到以后去翻路线图。路线图是归档，记忆记录才是会被复用的东西。

### 3.5 沉积管道：任务上下文 → 长期记忆

记忆不是任务结束时空想出来的，是执行过程中攒出来的。

```
执行期  边做边记 → 任务上下文（每张图一份，随图归档）
                    ↓ 在 record 类节点
沉淀    挑出跨任务有用的条目 → 长期记忆（带 when / applies / source）
```

- **任务上下文**是任务级的临时记忆，只服务这一张图的节点交接（详见 [路线图 schema §6.2](./roadmap-schema.md#62-任务上下文task-context)），不进长期记忆的检索
- **长期记忆**是跨任务资产，要过 `record` 节点那道元规则的筛
- 沉淀时 `source.node` 指向条目出生的节点，`source.thread` 指向那次任务

两条边界的意义：任务上下文允许粗糙（它只服务一次任务），长期记忆必须精炼（它要被反复注入）。**混在一起，要么长期记忆被任务流水污染，要么节点交接没有足够的细节。**

## 4. 验收标准（`done_when`）

只有两种合法形态，**不存在“模型自行判断”这一档**：

```yaml
# ① 可执行断言：harness 在沙箱里跑，退出码 / stdout 作为证据
type: exec
command: pnpm test
expect: exit 0                 # 也支持 stdout 匹配

# ② 用户断言：必须用户点确认才亮
type: user
prompt: 请看这张图是否满足空态要求
```

两条约束：

- **规划期冻结**，执行期不可改。要改必须走重规划。
- **红灯校验**：规划完成后、执行开始前，对每条 `exec` 断言在当前状态跑一次，**必须失败**。已经通过的说明节点多余或标准是假的。

## 5. 状态机与工具

散文记忆没有 pending 确认态：**写入即 active**。记忆写错是允许的，由用户或后续输入纠正。

```
active  ──被取代────────────────> superseded  （supersedes 指向新记录）
active  ──过期 / 被推翻──────────> retired
```

路由永远只读 `status: active` 且 `archive: false`。

| 工具 | 语义 |
|---|---|
| `memory_write` | 新建；带 `id` 则 upsert（revision 必须匹配） |
| `memory_patch` | 改字段或正文，`revision + 1` |
| `memory_supersede` | 原子：新记录 active + 旧记录 superseded + 双写指针 |
| `memory_retire` | 退役，记原因进日志 |
| `memory_archive` | 用户归档（`archive: true / false`） |
| `memory_route` | 输入场景 + 节点，返回该注入的记录；同时输出被裁掉的部分 |
| `roadmap_write` | 写路线图（结构型，校验） |
| `roadmap_lit` | 点亮节点，只能由验收求值写入，不接受模型自述 |
| `roadmap_changelog` | 执行期追加问题说明 |
| `memory_read` / `memory_search` | 追溯用；`search` 维持字面匹配即可 |

**符号级不变量**（写进代码当断言）：

- `status: active` 的记录 `id` 唯一、`revision ≥ 1`
- `supersedes` 形成链，不允许环
- 被注入的记录必须 `status: active` 且 `archive: false`
- `enforcement: must` 必须至少有一个 `applies.scenarios`（否则会在所有场景生效，多半是写漏）
- `status: lit` 的节点必须有 `evidence`，且 `evidence` 来自验收求值，不来自模型

## 6. 目录布局与两段式筛选

```
<数据根>/memory/
  scenarios/<场景>/
    records/<kind>/                  # 场景级散文记录
    features/<项目>/records/<kind>/  # 项目级散文记录
    plans/                           # 路线图（结构型，按场景、按项目分）
  _paths/
  _logs/                             # 执行事件（append-only）
```

**第一段（规划期，按场景筛）**

```
保留 status=active 且 archive=false，且（applies.scenarios 含当前场景 或为空）
无条件保留 enforcement=must
（只扫散文记录；roadmap 不参与路由）
```

**第二段（执行期，按节点选）**

```
从候选池保留：
  must                              —— 全节点生效
  applies.nodes 含 node.kind        —— 结构匹配
  applies.tags 与 node.tags 交集     —— 结构匹配
其余丢弃
```

三条纪律：

1. **不做语义匹配。** `tags` 是规划期显式标上的，执行期只做集合交集——同输入必得同输出，可复现。
2. **`must` 有总量参考线**（沿用 2000 字符，超了提醒整理，不拦）。它就是新的「AGENT.md 预算」。
3. **超预算时按 `must > should > info`、同级按 `updated` 倒序裁**，并把裁掉的记进装配清单——用户要能看见「这次因为预算没放这条」。

**主语是谁**：规则编排针对的主要是 `kind: convention`（见 §2.3）。`must` 级几乎都来自 convention；`decision` 参与路由时默认 `info`。

### 6.1 层常驻约束视图（取代每层 AGENT.md）

不再有手写的层交付文件。原本装在那份文件里的东西各有归宿：

| AGENT.md 里的段落 | 归宿 |
|---|---|
| 开工步骤、产物形态、默认做法 | 场景卡 → 规划期的路线图模板输入 |
| 必须遵守的（硬规则） | `enforcement: must` 的路由记录 |
| 软性纪律、粒度要求 | `enforcement: should` 的路由记录 |
| 已有什么工具 | 能力面（插件清单），不是内容 |

UI 提供**由数据生成的**「本层常驻约束」视图：把该场景下所有 `must` 记录 + 高优先 `should` 拼成一页，只读，不可手写。

为什么不影响安全线：`must` 记录在 `memory_route` 里是**硬命中**的，不经过检索；而「开工步骤」本来就该在规划期作为模板读，放在层文件里会和路线图重复。

## 7. 注入与日志的分工

| 存哪 | 存什么 | 可变性 |
|---|---|---|
| 记录文件 | 正文、结构字段 | **可变**（用户随时改） |
| 执行事件日志 | `memory-write`(id, revision, author)、`memory-inject`(node_id, **渲染后文本**、被裁掉的 id)、`roadmap-lit`(evidence) | **不可变** |

**注入事件存渲染文本本身，不能只存引用。** 因为文件可变——用户改了正文之后，只凭 `id + revision` 未必能重建当时那段 prompt。存文本是「模型可见即已记录」的最低成本实现。

`revision` 另做一件事：并发写入的乐观锁，对不上就拒绝并回显当前版本。

## 8. 从 mesync 迁移

现成字段直接映射：`kind` / `scope` / `scenario` / `project` / `title` / `created` / 正文。
需要补的：`id`、`status`（全设 active）、`when`（后补）、`applies`（先留空 → 档案型）。
企业现状没有路线图，所以结构型记录从零开始积累。

**`convention` 的迁移是个例外**：mesync 的旧记录没有这块，但旧 `AGENT.md` 里「纪律」「硬规则」「本场景的粒度」三段，正是 convention 的内容。迁移时按段落拆出来，逐条落成 `kind: convention` 记录，`enforcement` 由原文语气决定（「不许」→ `must`，「建议/倾向」→ `should`）。

迁移不追求一次性补全 `when`：先让旧记录以档案身份进来，谁能被用上再逐条升级——「泛化不是存一个抽象节点，而是把同一条记忆的 `when` 写得更一般」。

## 9. 待定

1. **`when` 的写作能力怎么落。** 已定：由 Agent 写，harness 提供写作能力——一份元规则（本身是 `kind: convention`，`applies.nodes: [record]`）+ `memory_write` 的软提示（空 `when`、无边界句时提醒，但不拦）+ 后置的真实样本库。待定的只是形态细节。
2. **`record` 节点的装配必须回看执行证据。** 这是逐节点装配里唯一的例外：要带上已完成节点的 goal + evidence + changelog 摘要，否则 Agent 写不出情形。需要定摘要的长度与形式。
3. **「本层常驻约束」视图的排序规则。**

（节点 kind 词表已定：`research / scope / implement / verify / review / record`，封闭枚举。）
（路线图的归档粒度已定：下图仅归档，不做模板沉淀层，不参与路由。）

## 10. 验收（这份 schema 落地了没有）

- 改一条记录的标题，引用它的路线图节点不受影响。
- 同一条记忆被改正文后，用当时的注入事件能还原当时的 prompt 片段。
- 给同一（场景 + 节点），`memory_route` 两次返回完全相同的结果。
- 把现有 mesync 数据跑一遍迁移，正文零丢失、无一条变成不可读。
- 归档的路线图不出现在 `memory_route` 的任何输出里。
- 每条从执行中沉淀的记忆都带 `source.node` 与 `source.thread`，可追回具体节点。
- `roadmap_lit` 无法被模型直接调用成功（只有验收求值能写点亮）。
- 一条 `convention` 与一条 `decision` 在 UI 上能被区分（不同颜色/图标），因为它们的生命周期不同。
