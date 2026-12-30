# 路线图 schema v0

> 新 harness 的第二份设计。
> 上游：[记忆 schema](./memory-schema.md)。本文仍是路线图目标设计，尚未实现；当前 memory 包只实现 file-backed memory tree（散文型 leaf），没有结构型 roadmap 记录。`@ifer-ai/runtime` 已落地 session/event log，`@ifer-ai/harness` 已落地最小 record node 适配器（显式 candidate + completed turn source → memory-pipeline）；完整 roadmap/executor/record 类节点仍未实现。
> 本文定「图长什么样、谁改得动、什么时候算完」，不定装配器与 UI 实现。

## 0. 一组前提（已在别的文档里定下，这里只引用）

1. **先想后做**：规划期产出图，执行期照着图走；规划与执行是两段，不是两种语气。
2. **逐节点小 loop**：loop 是执行内核，路线图是粗粒度编排。每个节点内部可以有多步 tool call。
3. **两段式装配**：规划期大装配出图，执行期按节点小装配，只装当前节点所需。
4. **执行期不可变**：节点、验收标准、顺序在 active 期间一律不可改。
5. **点亮靠验收**：`done_when` 由 harness 求值，模型不能自述完成。
6. **无共享会话历史**：节点之间的原始对话不传递。跨节点共享的是**显式产物**（`produces` / `consumes`）与**任务上下文**（§6.2 的策展文档），不是流水账。

## 1. 路线图是什么 / 不是什么

| 是 | 不是 |
|---|---|
| 一次任务「打算怎么走 + 实际怎么走」的完整记录 | 执行期的临时中间态（跑完就丢） |
| 结构型记录，要校验（代码要执行它） | 散文记录（不校验） |
| 长期留存、可归档 | 路由源（**不参与 `memory_route`**） |
| 重规划时被新版本取代的旧版本 | 会被就地修改的可变对象 |

## 2. 记录头部

```yaml
---
id: plan_8b2c4f0a91e3
kind: roadmap                 # 结构型
scope: project                # scenario | project
scenario: code
project: harness

title: 为新 harness 搭记忆基座
goal: 把记忆 schema 从设计落到可实现的文档   # 任务级目标，供 UI 展示，不参与判定

status: planning              # planning | active | paused | superseded | retired
outcome: null                 # null | completed | abandoned
archive: false                # 用户归档，同散文记忆的语义

created: 2026-12-06T15:30:00Z
updated: 2026-12-06T16:10:00Z
revision: 1
supersedes: null              # 重规划时指向被取代的旧图

labels: [architecture, memory]  # 仅供浏览/筛选，不参与路由
nodes: [...]                  # 见 §3
---
```

**没有 `applies`。** 路线图不参与当前 memory leaf 的 route（记忆 schema 的 route 只处理 leaf）。`labels` 只给 UI。

## 3. 节点

节点的字段分成两组，**这条分界是整份 schema 的核心**：

| 组 | 字段 | 谁写 | 何时 |
|---|---|---|---|
| **规划组**（冻结） | `kind` `title` `goal` `tags` `depends_on` `consumes` `produces` `done_when` `budget` | 规划器 | 提交时定，active 期间不可改 |
| **记录组**（追加） | `status` `attempts` `uses` `evidence` `changelog` `outputs` | **harness** | 执行期由求值与记录写入 |

记录组虽然是「执行期写入」，但它不是「改计划」——它是**执行事实**，和散文记忆的 `source`、点亮证据一样，只能追加不能回改。执行期不可变约束针对的是规划组。

```yaml
- id: n2
  # ── 规划组 ──────────────────────────────
  kind: research              # 封闭词表：research|scope|implement|verify|review|record
  title: 读 mesync 现行的记忆流程
  goal: 搞清 kind / scope / 检索 / 注入各自怎么做的，找出可复用与要修的点
  tags: [memory, architecture]     # 第二段筛选依据，规划期显式标
  depends_on: [n1]                 # 只能指向前序节点
  consumes:                        # 显式交接：要从上游拿什么
    - from: n1
      name: 现状清单
  produces: [现状清单, 问题清单]     # 本节点承诺交付的产物名
  done_when:                       # 见 §4，只有两种形态
    type: file
    path: docs/research-mesync.md
    expect: { exists: true, matches: "^## 现行流程" }
  budget:
    max_steps: 8                   # 节点内 loop 的步数上限

  # ── 记录组（harness 写）───────────────
  status: lit                      # pending | active | lit | failed
  attempts: 1
  uses: [mem_7f3a9c12e0d4, mem_2b1d]   # 本次装配注入了哪些记忆（供审计与 UI）
  outputs:                         # produces 的实际取值，供下游 consumes 取用
    现状清单: docs/research-mesync.md
  evidence:                        # 点亮证据，不可手改
    at: 2026-12-06T15:52:00Z
    kind: file
    detail: { path: docs/research-mesync.md, exists: true, matches: true }
    log_ref: _logs/step-17
  changelog: []                    # 执行期发现的问题，逐条追加
```

### 3.1 `kind` 的职责边界

`kind` **只管内容路由**（决定第二段筛选拉出哪些记忆），**不管工具权限**。

工具权限由 `phase` 决定：

| phase | 工具集 |
|---|---|
| `planning` | 读记忆、读场景卡、写路线图——**没有 bash / 写文件** |
| `executing` | 全套执行工具（bash、fs、web…）+ 点亮与 changelog |

理由是：如果让 `kind` 兼管工具，新增一个 kind 就会悄悄改变权限；两件事绑死，后面每次调词表都要先想清楚「它能不能跑命令」。

### 3.2 节点内 loop 的边界

节点内的小 loop 有 `budget.max_steps` 上限。**loop 能做什么，由节点定义，不由 loop 自己决定**：这一步的工具集与规则集在节点开始时定死，不随执行扩张。否则执行期又长回了「即兴发挥」的能力。

## 4. `done_when`：只有两种形态

不存在「模型自己判断」这一档。

### ① 可执行断言（`exec`）

由 harness 在沙箱里跑，退出码 / stdout 作为证据。

```yaml
type: exec
command: pnpm test
cwd: .                      # 可选，默认任务根
timeout_ms: 120000          # 可选
expect:
  exit: 0                   # 必需
  stdout_matches: "0 failed" # 可选，正则
```

### ② 文件断言（`file`）

同样属于「可执行断言」，只是不需要起进程——更便宜也更安全。

```yaml
type: file
path: docs/roadmap-schema.md
expect:
  exists: true              # 必需
  matches: "^# 路线图"      # 可选，正则
  not_matches: "TODO"       # 可选
```

### ③ 用户断言（`user`）

```yaml
type: user
prompt: 请看这张图是否满足空态要求
```

节点同时标 `needs_user_check: true`，执行到它必须停下来等确认。

### 4.1 三条约束

1. **规划期冻结**：执行期不可改。要改只能重规划。
2. **红灯校验**：规划提交前，对每条 `exec` / `file` 断言在当前状态跑一次，**必须失败**。已经通过的说明节点多余、或断言是恒真的假标准——**阻断提交**，退回规划器。
3. **`user` 断言豁免红灯**，但必须显式 `needs_user_check: true`。

### 4.2 为什么 `file` 要单列而不用 `exec`

用 `test -f` 去判文件存在当然也行，但那要走一遍 sandbox、起一个进程、承接 shell 转义。文件断言是 harness 自己的能力，不经过 shell——**能用更窄的机制就不要用更宽的**。这也让「断言」和「执行工具」在权限上分开：规划期没有 bash，但可以做文件断言。

### 4.3 失败分类：先判性质，再决定怎么办

`done_when` 失败后**不许直接重试**。先分类，因为不同性质的问题该走完全不同的路：

| 分类 | 判断依据 | 处置 |
|---|---|---|
| `bug` | 计划是对的，实现错了 | 允许重试，但必须带策略变更 |
| `plan` | 计划本身错（验收标准按计划无论如何满足不了） | **不重试**：写 changelog → `failed` → 触发重规划 |
| `external` | 外部条件不可控（网络、缺权限、缺依赖、用户环境） | 停下，向用户求助 |
| `unknown` | 判不清 | 停下，向用户求助 |

**`unknown` 归到「问用户」而不是「自己试」**，理由：判不清还继续试，就是在死胡同里绕——这正是要防的东西。

分类由 Agent 给出，但**由 harness 校验上限**：一个节点最多重试 `maxRetries`（默认 3）。到限仍未 `lit`，一律 `failed` 并进重规划，不管 Agent 说自己判的是哪一类。

### 4.4 禁止相同的 repeat loop

**重试必须与上一次不同。** 两次动作相同就不是重试，是原地打转。

落地方式：每次重试必须声明

```yaml
retry_plan:
  failure_class: bug          # bug | plan | external | unknown
  hypothesis: 上次失败是因为测试的 fixture 没清库
  change: 这次先跑 migrate reset 再跑测试
```

harness 给每次尝试算一个 **action signature**（该次尝试用到的命令集合 + 改动路径集合）。若本次签名与上一次完全相同 → **拒绝重试**，直接按「卡死」处理：写 changelog、`failed`、进重规划。

这和第 4 条的第二道防线（节点内 loop 的步数上限 `max_steps`）是两层：`max_steps` 防「磨太久」，action signature 防「绕圈子」。两者都要，因为它们不是同一种浪费。

## 5. 顺序与依赖

**顺序：** `nodes` 是有序数组，执行严格按数组顺序。

**依赖：** `depends_on` 只能指向前序节点（数组下标更小的），提交时校验无环、无前向引用。

之所以两者都要：顺序决定执行次序，依赖决定**重规划时哪些已完成的部分可以继承**（见 §8）。v1 不做 DAG 并行——单 Agent 顺序执行，DAG 只会增加校验负担而不产生收益。

**嵌套：** v1 不支持子路线图。一个节点就是一段工作，不再展开。需要展开时，用节点内部多步来承载。

## 6. 跨节点交接

交接有两个层次，缺一不可：

- **6.1 显式产物**——已经落盘的东西（文件）
- **6.2 任务上下文**——还没落成文件的东西（发现、判断、坑、悬而未决的问题）

前者靠声明，后者靠一本边做边记的文档。

### 6.1 显式产物（`produces` / `consumes`）

- 上游声明 `produces: [产物名...]`——承诺交付什么
- 下游声明 `consumes: [{from: n1, name: 现状清单}]`——要从谁那里拿什么
- 执行后，harness 把实际值写进上游节点的 `outputs[产物名]`
- 下游节点装配时，**按 `consumes` 把这些 outputs 物化进提示词**

**`outputs` 的值一律是文件路径，不支持摘要文本。** 强制落盘，理由：

- 摘要由模型写，两次任务写不出一样的摘要；路径是客观的
- 摘要漂移不会报错，路径找不到会当场炸
- 想交接「一句话的结论」，就写进任务上下文（§6.2）或一个文件——写不进任何文件的结论，本来就是还没想清楚的结论

校验：`consumes` 引用的 `(from, name)` 必须能在上游的 `produces` 里找到；找不到拒绝提交。

### 6.2 任务上下文（task context）

**为什么需要它**：产物只能交接「已经落成文件的东西」。而一个节点干活时真正积累的，大半还不是文件——读代码时理解的模块边界、当场做的一个取舍、踩到的一个坑、发现的一个悬空问题。这些东西不写下来，下一个节点就得从头再摸一遍，交接就出现 gap。

**它是什么**：每张路线图配一本**任务文档**，从规划期开始、执行期边走边记，和路线图一起归档。文件名带 plan id：

```
plans/plan_8b2c4f0a91e3.task.md
```

正文是 append-only 的条目：

```markdown
## [t3] finding — 记忆装配的两段筛选其实是两次独立调用
- 节点: n2
- 时间: 2026-12-06T16:20:00Z
- 要点: 第一段按场景筛候选池，第二段按节点从候选池里选。两者不是一次查询的两步，是两次独立调用。
- 影响: 装配器要暴露两个入口，不是一个。
- for_nodes: [research, implement]

## [t4] gotcha — mesync 的 search 只匹配 title+body
- 节点: n2
- 时间: 2026-12-06T16:24:00Z
- 要点: 中文近义词（「尺寸」/「size」）查不到。
- for_nodes: [research, record]
```

### 6.3 写什么，不写什么

**写**（必须满足其中之一，否则不写）：

| 类型 | 判据 |
|---|---|
| `finding` | 下一个节点不写下来就得重新摸一遍的事实 |
| `decision` | 执行期间当场做的、影响后续节点的取舍 |
| `gotcha` | 踩过一次、换个节点还会再踩的坑 |
| `open_question` | 判断不了、要留给后面或用户的问题 |
| `artifact` | 产出了什么、放在哪（指向 `outputs`） |

**不写**：

- **过程流水**（「我先试了 A，失败，又试了 B，然后 C」）——那是 `_paths` 的事，不是任务文档
- **文件里已经有的内容**（代码、文档正文）——指路径即可
- **只对本节点有效的东西**——留在节点内，不进文档

**「只要比较重要的任务记录，不要什么都往里面写」**——文档质量直接决定交接质量，所以它需要一条纪律，不是一个垃圾桶。

### 6.4 怎么注入

**装配时只给索引，不给全文。**

```
任务上下文（截至当前）：
- [t3] finding — 记忆装配的两段筛选其实是两次独立调用 (for_nodes: research, implement)
- [t4] gotcha — mesync 的 search 只匹配 title+body
- [t5] open_question — 旧记录要不要批量补 when
```

节点需要细节时，用 `task_context_read(ids)` 取全文。

三个后果，都是想要的：

1. **提示词体积是确定的**：索引只随条目数线性增长，不随正文长度增长
2. **标题必须自解释**：标题写不清楚，索引就白给——这反过来逼出好标题，是质量闸门
3. **不做语义匹配**：选哪些靠 `for_nodes` 显式标注（同 §7 的两段筛选纪律），不靠模型猜

### 6.5 质量纪律（是铃，不是闸门）

沿用 mesync 那条：**参考线有，上限没有；超了提醒整理，不拦。**

- 参考线：每张图的任务文档 **≤ 25 条**（或 3000 字符）。超了追加提示：按类型列出最多的是什么，给三个自问（有两条在说同一件事吗 / 哪条能被文件取代 / 哪条其实只对本节点有效）
- 不为凑数补条目
- 条目正文一旦写入不可改，只能追加新的；要纠正就追加一条并在新条目里指回旧 id

### 6.6 与长期记忆的关系

**任务上下文是原料，长期记忆是成品。**

```
执行期：边做边记 → 任务上下文（属于这张图，随图归档）
   ↓  在 record 类节点
沉淀：挑出跨任务有用的条目 → 长期记忆（带 when / applies / source）
```

- 不是所有条目都要沉淀。判据就是 memory curator 的规则（`packages/skills/assets/memory-curator/`）
- 沉淀时 `source.node` 就是这个条目出生的节点，`source.thread` 是这次任务
- 没被沉淀的条目随归档保留，不删——它仍然是这张图的一部分

这条管道回答了「记忆从哪来」：**不是任务结束时空想，是执行过程中攒下来的。**

## 7. 生命周期

```
planning ──提交（红灯校验通过）──> active ──用户暂停──> paused
                                    ▲                    │
                                    └──── 恢复（读最新文件）┘
                                     │
                                     ├─ 全部节点 lit ──> outcome=completed
                                     ├─ 用户/Agent 放弃 ─> outcome=abandoned
                                     └─ 重规划 ────────> status=superseded（新图 supersedes 指向它）
```

节点状态：

```
pending ──开始执行──> active ──验收通过──> lit
              │                    │
              │                    └─ 验收失败且用完重试 ──> failed
              └─ 执行中发现问题 ──> 追加 changelog（不改变状态）
```

规则：

- `lit` 必须有 `evidence`，且 evidence 只能由验收求值写入
- `failed` 必须有至少一条 `changelog`（说清为什么）
- `failed` 是重规划的触发条件，但不是唯一：用户主动要求也可以重规划

### 7.1 执行期冻结的是什么：内存里的计划快照，不是磁盘文件

这条要分得很清楚，否则「执行期不可变」会被误读成「文件只读」。

| | 能不能动 | 谁在动 |
|---|---|---|
| **磁盘上的路线图文件** | **随时可改** | 用户用编辑器直接改 |
| **本次执行所依据的计划快照**（内存） | **冻结** | 没有人——只在 pause/resume 边界重新加载 |

换句话说：**用户改文件不会改变正在跑的这次执行。** 执行器手里拿的是一份提交时捕获的快照（连同各节点的规划组指纹），它不随文件变化而变化。

由此得到两条可以同时成立的规则：

1. 执行期不可变——针对**快照**
2. 文件随时可改——针对**磁盘**

关键是**重新加载只在 pause/resume 边界发生**。没有别的入口。

### 7.2 暂停与用户修改

用户想改计划，走这条路径：

```
pause ──> 停到安全点（当前 step 结束，不硬中断）
        ──> status = paused
用户改文件（编辑器直改，或经 UI 的命令面）
resume ──> 重新读取文件 ──> 节点指纹比对 ──> 按指纹结果保留或重置 ──> 继续执行
```

#### 重新加载时，规划组与记录组的不同来源

**规划组以文件为准；记录组以日志为准。**

| 组 | 真源 | 文件里的那份是什么 |
|---|---|---|
| 规划组（`kind/title/goal/tags/depends_on/consumes/produces/done_when/budget`） | **文件** | 就是真源，用户改的就是它 |
| 记录组（`status/attempts/uses/evidence/changelog/outputs`） | **事件日志** | 只是上次写入的投影；恢复时会被日志折叠的结果覆盖 |

这条的含义要说白：**用户在编辑器里手改 `status` 或 `evidence` 是没有效果的**——恢复时会被日志覆盖。想改变执行状态，只能通过命令面（点确认、重试、放弃），因为那些动作才会写入日志。

#### 节点指纹：改了计划的节点必须重置

这是恢复时绝不能漏的一步。否则会出现：用户把某节点的 `done_when` 改了，而它之前已经 `lit`——那就是**用旧标准点亮的节点，新标准一次都没跑过**。

做法：提交时为每个节点算一个**规划组指纹**（`plan_hash`，规划组字段的规范化哈希），写进 `plan/committed` 事件。恢复时逐节点比对：

| 指纹 | 处置 |
|---|---|
| 与日志里的相同 | 保留原状态（含已点亮与其 evidence） |
| 不同 | **重置为 `pending`**，清空该节点的 `evidence`，记 `node/invalidated` 事件 |
| 新增节点（原图没有） | 按正常节点：`pending`，且**要参与红灯校验** |
| 消失节点（用户删了） | 记 `node/removed` 事件；若它已 `lit`，它的 `outputs` 不再可解析，**下游 `consumes` 必须在恢复时重新校验** |

那条「新增节点要参与红灯校验」容易被忽略：红灯校验（验收标准在当前状态必须失败）在提交时跑过一次，但那时还没有这些新节点。**恢复时的等价规则是：新增节点的断言如果在当前状态已经通过，同样阻断恢复。**

#### 如果用户在运行中改了文件

文件 watcher 会发现改动，但**不生效**——因为当前执行拿着的是快照。处置：

1. 记一条 `plan/stale-change` 事件（含文件路径与 mtime）
2. UI 上提示「改动已保存，暂停后才生效」
3. 用户主动 `pause` 后，下次 `resume` 才重新加载

这条规则也解释了为什么「执行期不可变」不会让用户觉得被锁住：**他想改随时能改，只是要按一次暂停。**

#### 与 Agent 侧重规划的分工

两种「计划要变」的来源，走两条不同的路：

| 来源 | 机制 | 结果 |
|---|---|---|
| **Agent** 执行中发现计划本身有问题 | 写 `changelog` → `failed` → 重规划 | **新图** supersede 旧图，旧图完整留档，可 diff |
| **用户** 主动修改 | pause → 改文件 → resume | **同一张图**，`revision + 1`，只记录被改节点的失效与重置 |

两条路都要，因为它们回答不同的问题：前者是"这次的计划错了"，后者是"我想换个做法"。把它们混成一条，要么让用户改一个小细节也要走重规划（太重），要么让 Agent 的错误修改悄悄混进同一张图（不可追溯）。

## 8. 重规划与继承

重规划 = 新 roadmap 记录 + 旧记录 `status: superseded` + `supersedes` 指针。旧图保留，可 diff。

注意与 §7.2 的「用户暂停修改」区分：那是同一张图的 `revision + 1`，这是换一张新图。判据是**谁提出要改**——Agent 发现计划错 → 重规划；用户想换个做法 → 暂停修改。

**继承已点亮的节点**：新图的节点如果不是重做的，按引用方式继承，避免重复劳动：

```yaml
- id: n2
  carried_from: { plan: plan_8b2c4f0a91e3, node: n2 }   # 指向旧图节点
  status: lit
  evidence: ...      # 保留原证据
```

三条规则：

1. 继承节点**不重新执行**，也不参与新图的红灯校验（它已经亮了）
2. 继承节点的 `outputs` 一并带过来，下游 `consumes` 仍能解析
3. 继承只允许指向**同一场景、同一项目**的旧图

## 9. 执行流程（一次任务的全貌）

```
规划期（phase=planning，无 bash）
  1. 第一段装配：场景卡 + 场景级/项目级的 must 与候选记忆（候选带 when）
  2. 读候选时的 when，给节点标 tags
  3. 产出 nodes（规划组字段齐全）
  4. 红灯校验：每条 exec/file 断言必须失败 → 通过则提交
  5. 用户可随时查看，不设全局审阅门；
     只有 done_when.type=user 的节点会在执行时阻塞等待

执行期（phase=executing）
  若收到 pause：在当前 step 结束处停下 → status=paused
  若在 paused 期间收到 resume：
      重读文件 → 逐节点比 plan_hash
        相同 → 保留状态（含已点亮）
        不同 → 重置 pending，记 node/invalidated
        新增 → pending，须过红灯校验（已通过则阻断恢复）
        消失 → 记 node/removed；若已 lit，下游 consumes 重新校验
  对每个节点 n：
    a. 第二段装配：
         must
         + applies.nodes 命中 n.kind
         + applies.tags 与 n.tags 交集
         + consumes 物化（文件路径）
         + 任务上下文索引（§6.4，只给 id+类型+标题）
    b. 节点内 loop（≤ max_steps）
         过程中按需 task_context_append、task_context_read
    c. loop 退出 → 求值 done_when
         ├─ 通过 → lit（写 evidence + outputs）
         ├─ 失败 → 分类（§4.3）
         │     ├─ bug      → 检查 action signature 是否与上次相同
         │     │              相同 → 判卡死，failed
         │     │              不同 → 重试（attempts+1），必须带 retry_plan
         │     ├─ plan     → failed（写 changelog），不重试
         │     └─ external/unknown → 停下，向用户求助
         └─ 重试达 maxRetries → failed
  遇 failed → 暂停，触发重规划
  全部 lit → outcome=completed
```

两个例外值得记住：

- **`record` 类节点**：装配里额外带上已完成节点的 goal + evidence 摘要（仍是摘要，不是全文），否则写不出「情形」；它的输入本来就是「刚发生的事」。
- **`user` 断言节点**：执行到它必须停，等用户确认，不超时。

## 10. 校验规则（结构型记录必须校验）

提交时逐条检查，任一不过则拒绝：

1. `nodes` 非空，节点 `id` 全局唯一
2. `kind` 在封闭词表内
3. `done_when.type ∈ {exec, file, user}`，必填字段齐全
4. `depends_on` 只指向前序节点，无环
5. `consumes` 的 `(from, name)` 必须在上游 `produces` 中存在
6. `produces` 名字在图内不重复（同一节点内也是）
7. `needs_user_check: true` 时 `done_when.type` 必须是 `user`
8. **红灯校验**：每条 exec/file 断言在当前状态必须失败
9. `active` 期间，规划组字段不可变（写入时拒绝）

执行期另外四条（写入时校验）：

10. `retry_plan` 必填 `failure_class / hypothesis / change`
11. 同一节点连续两次尝试的 action signature 不得相同
12. `outputs` 的值必须是已存在的文件路径（不是摘要文本）
13. **恢复（resume）时**：文件里的记录组字段一律忽略，以日志折叠结果为准

## 11. 事件

```
plan/committed      { plan_id, node_count, redlight: [{node, result}] }
node/started        { plan_id, node_id }
node/retried        { plan_id, node_id, attempt, failure_class, hypothesis, change, signature }
node/stuck          { plan_id, node_id, signature }
plan/paused         { plan_id, at_step }
plan/resumed        { plan_id, revision, changed_nodes, invalidated_nodes, added_nodes, removed_nodes }
plan/stale-change   { plan_id, path, mtime }         # 运行中改文件：不生效
node/invalidated    { plan_id, node_id, old_hash, new_hash }
node/removed        { plan_id, node_id, was_lit }
node/lit            { plan_id, node_id, evidence, outputs }
node/failed         { plan_id, node_id, failure_class, changelog_ref }
task_context/entry  { plan_id, entry_id, node_id, type, title, for_nodes }
plan/completed      { plan_id, outcome }
plan/superseded     { old_plan_id, new_plan_id }
```

这些进 append-only 日志（`_logs/`），与未来运行时事件日志里的 `memory-inject` 同属一个通道（当前未实现）。

`node/stuck` 单独记一条事件，因为它和普通失败不同：它不是「做错了」，是「卡住了」。以后回看这次任务，这条最值钱。

## 12. 待定

1. **`max_steps` / `maxRetries` 的默认值。** 建议 `max_steps: 8`、`maxRetries: 3`，但真实任务里可能太紧或太松，先给默认值再观察。
2. **任务上下文索引的截断策略。** 条目多于参考线时，索引按什么排：按 `for_nodes` 过滤（只给命中当前节点类型的）、还是全给然后截断。倾向前者。
3. **失败分类的可信度。** 现在 Agent 自己报 `failure_class`，harness 只校验重试上限。是否需要在 `plan` 类失败时做交叉验证（比如由重规划器复核），避免 Agent 为了省事把 bug 报成 plan、或者反过来。

## 13. 验收（这份 schema 落地了没有）

- 一张图提交后，执行期改任何一个规划组字段都被拒绝。
- 一条 `exec` 断言在规划完成时已经通过 → 提交被阻断，并说明是哪个节点。
- 断言失败 → 节点最终 `failed`，且必然带 changelog。
- 同一节点两次尝试 signature 相同 → 被判卡死，不进入重试。
- `failure_class: plan` 的节点不会重试。
- `failure_class: external / unknown` 的节点会停下来等用户，而不是自己继续试。
- 重规划后，旧图保留可读，新旧节点能按 `id` 对上，diff 可算。
- 继承的 lit 节点不重新执行，下游 `consumes` 仍能解析到它的 `outputs`。
- `outputs` 指向不存在的文件 → 写入被拒绝。
- 同一次节点装配，两次运行的结果完全相同（同输入同输出）。
- 节点装配里能看到任务上下文的索引，但看不到正文。
- 任务文档超过参考线时，有人看见提醒，但写入没有被拦。
- `record` 节点的提示词里能看到前序节点的 evidence 摘要。
- 运行中改路线图文件 → 不生效，记 `plan/stale-change`，UI 提示需暂停。
- 暂停后把某节点的 `done_when` 改掉 → resume 后该节点重置为 `pending`，旧 evidence 清空。
- 暂停后只改了一个节点的 `goal` → 其余已点亮节点保持 `lit`，不被连带重置。
- 恢复时新增的节点，其断言若在当前状态已通过 → 阻断恢复。
- 在编辑器里手改文件中的 `status` → resume 后被日志覆盖，不产生任何效果。
