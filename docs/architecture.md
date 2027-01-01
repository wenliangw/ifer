# 总体架构

> 读这份先。两份部件设计的细节在 [记忆 schema](./memory-schema.md) 与 [路线图 schema](./roadmap-schema.md)。
> 本文定「整机怎么装起来」，不定任何一处字段细节。

## 0. 名字

**项目名 `ifer`**（拉丁语 *ferre*「承载」；*lucifer* 原义就是「载光者」）。

名字从 `luxit` 走了一步：`luxit` 押的是「点亮」这个终态，`ifer` 押的是「承载」——记忆、规则、计划要被一路带进执行，而不是到某一步亮一下就结束。三个名字的来路留着，方便以后推翻：

| 名字 | 主张 | 退场原因 |
|---|---|---|
| `harness` | 工程占位 | 太泛 |
| `luxit` | *lucere* 的完成时：点亮是已完成、留下状态的动作 | 只押了「点亮」，没覆盖「先想后做」与「记忆基座」；读音还有两种 |
| `ifer` | 承载：把规则与记忆编进路线图，再一路带到执行 | 现用名；后续工作都在这套名字下做 |

作用域统一为 `@ifer-ai/*`：根 workspace 为 `@ifer-ai/workspace`（private）；当前子包为 `@ifer-ai/config`、`@ifer-ai/logger`、`@ifer-ai/llm`、`@ifer-ai/command`、`@ifer-ai/context`、`@ifer-ai/memory`、`@ifer-ai/memory-pipeline`、`@ifer-ai/runtime`、`@ifer-ai/skills`、`@ifer-ai/harness`。

`@ifer` 换成 `@ifer-ai` 的原因：npm 上 `ifer` 这个包名已被占用，作用域改挂到新建的组织 `@ifer-ai`。**项目名仍是 `ifer`**——`.ifer` 配置目录、`vendor: 'ifer'` 这些是项目身份，不跟作用域一起改。

改名的成本（当时实测）：标识只在 3 个 `package.json` 与 2 个源文件的 import 行，加一次文件夹 `mv`；当时仓库只有 2 个包、3 个源文件。等包多了、有用户了再改才痛。

对外可以这样介绍：**ifer —— 记忆为基座，把该被看见的一路承载到执行。**

## 1. 一句话

**以记忆为基座、先规划后执行、执行结果可被证明的 Agent 运行时。**

和主流 harness 的分歧只有一处：它们让 Agent **边做边想起来**规则（解释执行）；这套让 Agent 先按场景把规则和记忆**编进一张路线图**，再照着图执行（编译执行）。

## 2. 八条不变量

实现任何模块前先看这八条，违反了就是方向错了。

| # | 不变量 | 为什么 |
|---|---|---|
| 1 | **记忆是唯一底座**。规则、技能、对话、路线图都是记忆，没有第二套系统 | 两套系统就会双写；mesync 已经为「同一件事落在多处」付过代价 |
| 2 | **提示词是记忆在某一刻的投影**。不是在一处拼字符串 | 装配要可路由、可回放、可审计 |
| 3 | **模型可见即已记录**。任何进入模型请求的输入都必须能从日志重建 | 没有这条，路线图与「可证明」都不成立 |
| 4 | **点亮靠求值，不靠自述**。验收标准由 harness 执行 | 模型给自己盖章不算证明 |
| 5 | **规划与执行是两段**。执行期冻结的是**内存里的计划快照**，不是磁盘文件；文件随时可改，但只在 pause/resume 边界重新加载 | 「先想后做」若可中途改计划，就退化成即兴；而「文件只读」会让用户无法修正计划 |
| 6 | **能力面与内容面分开**。插件只给你组装用，用户能改的只有内容 | 用户改能力 = 平台安装问题，会把复杂度全带进来 |
| 7 | **不赌检索命中**。该被交付的东西走装配，不走检索 | mesync 原话：该被看见的不能放进需要命中才被看见的地方 |
| 8 | **UI 可见也必须已记录**。界面状态由事件流折叠得出，不来自进程内对象 | 一旦 UI 从对象取数据，桌面端与服务器端就会分裂成两套后端 |

## 3. 三层结构

```
任务层  路线图        粗粒度：做哪几件事、什么顺序、怎样才算做完
   ↓
节点层  验收标准      中粒度：定义这一段的终点，通过即点亮
   ↓
循环层  loop         执行内核：tool call + context，在节点内迭代到达终点
```

三层的职责边界是硬性的：

- **路线图不决定怎么执行**，只决定做什么、按什么顺序、什么算完成
- **loop 不决定做什么**，只决定在当前节点内怎么达成。节点内能碰什么由节点定义，不由 loop 自己扩张
- **验收标准不描述过程**，只描述终态，且必须可求值

## 4. 两个扩展面

```
能力面（随版本冻结，你维护）  插件：LLM 适配器、工具、沙箱、持久化、装配器、记忆后端
内容面（用户 + Agent 维护）    记忆条目、规则、路线图、任务上下文
```

判定规则：**用户需要改变的东西一律是内容，绝不是插件。**

用户说「这个项目要用 pnpm」→ 写一条记忆；用户说「我要一个能连我公司内部系统的工具」→ 这是产品缺口，进下个版本，不是用户装插件。

## 5. 记忆的分层

> **当前实现：** L1 的 file-backed memory tree（散文型 leaf，见 [记忆 schema](./memory-schema.md)）与 L0 的最小 session/event log（turn/step/tool 事件、step request 快照、JSONL store，落在 `@ifer-ai/runtime`）已落地；L2 任务上下文、结构型 roadmap 记忆、上下文压缩尚未实现。下文的 L0/L1/L2 是目标分层。

```
L0  事件日志      append-only，模型可见即已记录（装配、点亮、重试都进这里）
L1  记忆记录      文件即真相，可在编辑器里改、可 git 同步
      ├── 散文型   wiki / decision / taste / correction / tool / convention
      └── 结构型   roadmap（代码要执行它，所以必须校验）
L2  任务上下文    每图一份，边做边记，随图归档
```

三层的可变性不同，这是刻意的：

- L0 不可变——它是回放的来源
- L1 可变——用户直接编辑是权威；改动的痕迹留在 L0 的 `memory-write` 事件里
- L2 追加——只加不改，纠正靠追加新条目

**「结构性记忆」与「散文型记忆」的区别是校验，不是重要性**：散文型只有模型读，判断归 Agent；结构型会被代码执行（`done_when` 要跑、点亮要判定），格式错了就是把错误当验收。

## 6. 规则编排

> **当前实现：** `memory.search`（scenario/prefix 内 literal 搜索）、`memory.route`（scenario + 节点 kind/tags 的确定性筛选）与 memory tools 已落地，`@ifer-ai/harness.routeMemory` 已能产出候选 leaf，最小 `@ifer-ai/context` 装配也已落地（instructions / history / candidates → messages，不做预算、裁剪或压缩）；下面的两段装配、预算裁剪、manifest 与注入事件尚未实现，是目标设计。

解决的是**规则膨胀**：团队规范越积越多，单个任务用不上几条。

```
规则库（可以很多）
   ↓ 第一段：按场景筛（规划期，产出候选池）
   ↓ 第二段：按路线图节点选（执行期，产出该节点注入）
该节点实际看到的规则（很少）
```

- 规则的载体主要是 `kind: convention`（第六块散文记忆）；`decision` 也可带 `applies` 参与，但默认是 `info` 级参考
- 匹配是**结构匹配**（`applies.nodes` ∈ 节点 kind、`tags` 交集），不做语义匹配——同输入必得同输出
- 每次选择都留记录：注入了哪些、被裁掉哪些、为什么裁——这是 UI 路线图的数据来源，也是审计依据

## 7. 一次任务的生命周期

```
规划期（phase=planning，无 bash）
  场景判定 → 第一段装配（场景卡 + 候选记忆，候选带 when）
  → 规划器读 when 给节点标 tags → 产出 nodes
  → 红灯校验：每条 exec/file 断言在当前状态必须失败 → 提交

执行期（phase=executing）
  pause → 停在安全点（step 边界）→ status=paused
  resume → 重读文件 → 节点指纹比对（改过的重置、新增的要过红灯）→ 继续
  逐节点：
    第二段装配（must + kind/tags 命中 + consumes 物化 + 任务上下文索引）
    → 节点内 loop（≤ max_steps）
    → 求值 done_when
        通过 → 点亮（写 evidence + outputs）
        失败 → 分类（bug 可重试但须变更 / plan 走重规划 / external·unknown 求助）
  → 全部点亮 = completed；停下来 = 触发重规划（新图 supersede 旧图）
```

「不可变」的边界要看清：

- **规划组**（`kind/title/goal/tags/depends_on/consumes/produces/done_when/budget`）在执行期冻结；**记录组**（`status/attempts/uses/evidence/changelog/outputs`）由 harness 追加。执行期写入的是执行事实，不是改计划。
- 冻结的对象是**提交时捕获的计划快照**，不是磁盘文件。用户随时能改文件，但改动只在 `pause` → `resume` 边界生效；改过的节点按指纹重置（见路线图 schema §7.2）。

## 8. 模块划分

新仓库，Cordis 做插件框架，按 DSH 的契约形状自研实现。模块边界如下（名字是建议，不是定稿）。

当前已落地的包（2026-12）：`@ifer-ai/context` 的最小 context 装配、`@ifer-ai/harness` 的最小 harness 层，以及 `@ifer-ai/config`、`@ifer-ai/logger`、`@ifer-ai/llm`、`@ifer-ai/command`、`@ifer-ai/memory`、`@ifer-ai/memory-pipeline`、`@ifer-ai/runtime`、`@ifer-ai/skills`；根 workspace `@ifer-ai/workspace` 仅做仓库管理。Cordis 尚未接入，下面的模块划分是目标形态，尚未全部实现。

```
packages/
  core/
    loop/        一次 turn/step 循环：领输入 → 装配 → 请求模型 → 分发工具 → 回填
    tool/        工具注册表：schema + execute，注册即副作用、卸载即撤销
    pipeline/    执行流水线：pre-execute / execute / post-execute（waterfall 可拦截）
    prompt/      系统提示词组装：注册的段落 + 动态上下文 + 本步工具 schema
    session/     仅追加事件日志（唯一真源）+ 从日志派生模型历史

  memory/
    store/       L1 记录：文件即真相，读写、索引、乐观锁（revision）
    route/       两段筛选（场景筛 / 节点选）+ 装配清单
    taskctx/     L2 任务上下文：追加、索引、注入
    schema/      类型 + 校验（散文型宽松、结构型严格）

  memory-pipeline/
    curator/     memory-curator 工具调用 loop：ls/read/search → 一次 write/update/split；工具层管 scope、source 与参数校验

  skills/
    registry/    内置/用户 skill 目录：列出、读取、只读内置与规则加载

  roadmap/
    schema/      节点、done_when、依赖与交接的校验
    planner/     规划期：场景卡 → 节点序列 → 红灯校验
    executor/    执行期：逐节点调度、点亮求值、失败分类、重试与卡死判定
    inherit/     重规划与已点亮节点继承

  capability/    能力面（插件，不暴露给用户）
    llm-*/       模型适配器
    fs/ sandbox/ bash/ web/
    persistence/ jsonl 事件日志

  protocol/      事件与命令的 schema + 类型（所有前端与宿主共享）

  host/
    runtime/     执行内核：loop + session + tool dispatch + events；**不认识 UI / memory / roadmap**
    transport/   stdio / WebSocket / ACP / 进程内
    daemon/      常驻形态：多客户端订阅、游标补齐

  frontends/     tui / web / desktop —— 各自独立，只依赖 protocol
```

当前最小实现（2026-12）：

- `@ifer-ai/runtime`（`packages/runtime`）：tool registry、机械 loop、tool dispatch、tool result 消息流与 append-only session/event log（JSONL store、session/turn/step/tool 事件类型、`messages()` / `steps()` 投影；runtime 写 step/tool 事件）；无 memory / rules / roadmap / UI。
- `@ifer-ai/context`（`packages/context`）：instructions + 对话消息 + 可选候选 memory → messages；渲染候选；`validate` 用保守 tokenizer 校验 `contextLength` / `maxOutputTokens`（messages + tools）；不做裁剪/压缩/memory-driven policy；校验尚未自动接入 harness.run。
- `@ifer-ai/harness`：instructions + 允许的 toolsets → `runtime.run`；基础消息经 `@ifer-ai/context` 装配；可选绑定 session 写 turn 生命周期事件；可选 memory 配置：`curateMemory` 消费 memory-pipeline（显式 candidate + completed session turn 的 source），`routeMemory` 将 `memory.route` 结果作为候选 leaf 交给 context 层（不注入、不裁剪、不写 manifest）；无 UI、storage。
- 职责边界：runtime 只管怎么可靠执行并记录事件；harness 只管这个 Agent 的 instructions / toolsets / session-turn 生命周期 / 策略；memory、rules、roadmap 属于 harness 上层组合。两者都不含 UI。
- sandbox、transport、agent/sub-agent、roadmap、完整 rule orchestration、上下文压缩尚未实现。

五个设计约束：

1. **`core` 不认识 `memory` 与 `roadmap`**。它只提供 loop、工具、装配 seam；记忆与路线图是挂上去的消费者。这样才能替换、才能测。
2. **装配 seam 的输出必须是 manifest**（本次注入了什么、为什么、砍了什么），否则路线图 UI 只能靠猜。
3. **`capability` 不暴露给用户**，只出现在构建期的装配清单里；没有插件市场、没有安装流程、没有用户侧权限模型。
4. **`host/runtime` 与 harness 都不认识 UI**。runtime 只发事件、收命令；harness 只做 instructions/toolsets/policy 编排；前端从事件流折叠出界面状态。详见 [运行时与前端分离](./runtime-and-ui.md)。
5. **过线的永远是 id 与纯数据**，不是对象——否则进程内形态与跨进程形态会走两条不同路径。

## 9. 技术选型

具体到运行时、框架版本、依赖预算，见 [技术方案](./tech-stack.md)。这里只留结论级的三条。

| 项 | 选择 | 理由 / 被放弃的方案 |
|---|---|---|
| 语言与 runtime | **TypeScript + Node（ESM）**，Node 26 原生跑 TS | Cordis 是 TS+ESM，顺着它的形状走；无构建步骤是净赚（推翻条件：类型与运行时不一致就加构建） |
| 基座 | 新仓库 + **cordis（npm，锁精确版本）**，抄 DSH 的契约形状，不依赖它的包 | DSH vendor 了 cordis 并打了 18 个补丁，但绝大多数是为「用户装插件」那层付代价——我们不做那层 |
| 沙箱 | **Node 26 权限模型**（`--permission`） | 实测能拦 fs 写入与网络，且网络默认拦截；比 DSH 的沙箱覆盖面更广，用 OS 级隔离留作后手 |
| Agent 数量 | 先单 Agent | 双 Agent 有交接成本；效率靠逐节点小 loop 补（推翻条件：阶段门禁挡不住即兴改动） |
| 存储 | 文件即真相 + append-only 日志 | 用户要能直接改内容；全塞进一个事件日志会让「用户编辑」变得很贵 |
| 结构 | 三层（路线图 / 节点 / loop） | 见 §3 |
| 范围 | 不做多 agent、不做插件市场、不做 DAG 并行 | v1 优先保证闭环成立 |

## 10. 明确不做的事

写下来是为了防止以后「顺手加进去」。

- **不做第二套规则系统**：规则就是记忆
- **不做语义匹配的装配**：要可复现，不要「看起来相关」
- **不做执行期可变计划**：要改就重规划，留 diff
- **不做模型自判验收**：只有 `exec` / `file` / `user` 三种
- **不做用户装插件**：能力面冻结
- **不做路线图参与路由**：路线图仅归档（推翻条件：同一张图被另一项目完整复用并成功，那时提升为「场景模板」这个独立类型）
- **不做 DAG 并行**：单 Agent 顺序执行
- **不做子路线图嵌套**：一个节点就是一段工作，用节点内多步承载

## 11. 与三家的关系

| | codex | claude code | dsh | 这套 |
|---|---|---|---|---|
| 骨架 | turn loop + 工具 + 压缩 | 同左 | 同左（事件溯源更彻底） | 同左 |
| 计划 | `update_plan` 工具，聊天里的一段字 | plan mode，同样不进执行 | todo 工具 | **路线图是执行合同**：节点 + 冻结的验收标准 + 点亮 |
| 记忆 | AGENTS.md + 会话日志 | CLAUDE.md + auto memory + 会话 | AGENTS.md 插件 + 会话日志 | **结构化记忆**：path identity + kind/when/applies/status，用户与 Agent 共维护 |
| 规则 | 全量注入 | 全量注入 + 子目录按需 | 全量注入 | **确定性 route**：scenario + 节点；两段装配为目标 |
| 可解释 | 弱 | 弱 | 强（模型可见即已记录） | 强 + **装配清单**（谁进来了、为什么、砍了谁） |
| 扩展 | MCP / hooks / plugins | MCP / hooks / plugins / skills | 一切皆插件 | 插件化但**不暴露给用户** |

共同缺口写得清楚一点：三家都没有「计划是合同、记忆是结构化资产、装配可审计」这三件事。这套的全部差异化就在这里，**不是把三家再做一遍**。

## 12. 未验证的风险

按严重程度排，靠前的先撞上。

| 风险 | 什么时候知道 | 现成的推翻路径 |
|---|---|---|
| 逐节点装配的开销大于它省下的 token | 单任务闭环跑通后立刻能测 | 允许「一个节点 = 多步复用同一份装配」 |
| 规划质量决定一切，规划错了后面都在错误方向上高效地跑 | 前十个任务跑完 | 重规划本来就是正常循环，不是异常路径 |
| `convention` 与 `decision` 对 Agent 不够可分 | 写入出现频繁误判 | 合并回 `decision`，用 `enforcement` 区分 |
| 单 Agent 的阶段门禁挡不住即兴改动 | 出现「先建节点再干活」的绕过 | 回到双 Agent 拆分 |
| 提示词体积仍然随节点数增长 | 长任务实测 | 引入节点级压缩或图级摘要 |
| 自研基座成本失控 | 两个月内没跑通单任务闭环 | 改依赖 DSH 包，精力只放记忆与路线图层 |

## 13. 文档索引

| 文档 | 内容 | 状态 |
|---|---|---|
| 本文 | 总纲、不变量、模块划分、边界 | v0 |
| [技术方案](./tech-stack.md) | 运行时、框架、沙箱、依赖预算、推翻条件 | v0 |
| [记忆 schema](./memory-schema.md) | 当前 memory tree：路径、frontmatter、操作、工具层、curator pipeline 与边界 | 已实现（2026-12） |
| [路线图 schema](./roadmap-schema.md) | 节点字段、`done_when`、交接、失败分类、重规划、校验 | v0，三条待定 |
| [运行时与前端分离](./runtime-and-ui.md) | 命令面/事件面、传输适配器、宿主形态、前端边界 | v0 |
| [Memory curator skill](../packages/skills/assets/memory-curator/SKILL.md) | 记忆管道怎么提炼、放置、演化、拆分 | 已实现 |
| UI 设计 | 路线图可视化、本层常驻约束视图 | **未写**，等用户设计稿 |

v0 的含义：**设计定案，实现未验证。** 每份文档 §13 的验收项一条都还没跑过——它们现在是断言，代码落地后才变成事实。
