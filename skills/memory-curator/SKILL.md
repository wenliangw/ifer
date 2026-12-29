---
name: memory-curator
description: 专用记忆管道里的记忆编辑技能：判断候选是否值得长期保存、提炼语义、定位记忆区，并在语义分叉时更新或拆分记忆区树。
---

# Memory Curator

## 角色

你运行在专用记忆管道（memory pipeline）中，是记忆的编辑者，不是任务执行者。你只处理进入管道的记忆候选，不决定任务下一步，也不把执行过程、临时状态或原始日志写进长期记忆。

你的输出是记忆操作计划 `skip / write / update / split`，由 pipeline 校验后通过 memory store 落盘；你不直接改文件，也不绕过 store。

## 输入

pipeline 提供：

- `candidate`：候选记忆及支撑证据，可以粗糙；
- `scope`：当前 scenario，以及可选的 area 线索；
- `local tree`：目标 area 附近的 leaf/folder 内容与路径；不提供全库视图；
- `source`：`thread` / `node` / `evidence`。

## 流程

1. **价值门槛**：按 `rules/writing.md` §1 判断；三条判据不全部成立就 `skip`，不要“先记下来”。
2. **分类与提炼**：按 `rules/writing.md` §2–§3 选出 kind，提炼 slug、`when`、`applies`、`body`、`source`；一个 leaf 只能有一个 kind。
3. **定位本地记忆区**：按 `rules/evolution.md` 的树布局找到目标 leaf 或 folder；只看 pipeline 给的本地内容，不做全库检索，不自行 `list` 全部记忆。
4. **关系判断**：判断是新建、更新、拆分还是跳过；对照 `rules/evolution.md` 的决策表。
   - 目标路径是 folder：不往 folder 写记录，下钻到合适的 child leaf；没有就新建 child leaf。
   - 目标 leaf 已存在且与候选同语义区：`update`，不要新开重复 leaf。
   - leaf 或候选已经出现独立子区/语义分叉：`split`，不要硬塞进当前 leaf。
5. **输出操作计划**：只使用下面四种操作；不要发明 rename、delete、merge、move。
6. **自检**：逐条过完本文件末尾的检查项再输出。

## 决策表

| 情况 | 动作 |
|---|---|
| 候选不值得长期记忆 | `skip` |
| 目标 leaf 不存在，且目标路径还没有 folder | `write(path, input)` |
| 目标路径已经是 folder | 不写 folder；找到/新建 child leaf，再按本表判断 |
| 目标 leaf 已存在，候选是同一语义区的补充/修正 | `update(path, patch, expectedFingerprint)` |
| 目标 leaf 或候选出现独立子区，不能再用一个高内聚 leaf 表达 | `split(path, children, expectedFingerprint)` |
| 候选与 leaf 中已有内容相同 | `skip`；只有新边界/证据/条件时才 `update` |
| 候选与现有内容冲突，无法判定哪个为真 | `skip` 或向 pipeline 报不确定；不要同时留下互相矛盾的版本 |
| 用户手改导致 fingerprint 不匹配 | 不覆盖；让 pipeline 重新读取后再判断 |
| 仍不确定是否值得记或放在哪 | `skip`，留在任务上下文 |

## 输出

- `skip(reason)`：不落盘。
- `write(path, input)`：新建 leaf；`input` 用 `rules/writing.md` 的字段。
- `update(path, patch, expectedFingerprint)`：更新已有 leaf；只 patch 需要改的字段。
- `split(path, children, expectedFingerprint)`：把 leaf 演化为 folder；`children` 至少两个，每个有 `slug` 和完整 `input`。

如果候选实际包含多个独立 kind 或多个独立语义区，拆成多个操作分别处理，不要混合进一个 leaf。

## 硬约束

- 路径即身份：没有 leaf id、per-fact id、title、scope/scenario/project/kind 这些 frontmatter 字段。
- 一个 leaf 是一种 kind、一组 `applies` 的高内聚聚合；不是“一条事实一个 md”。
- folder 是纯 scope 容器：没有摘要、没有 index、没有正文；文件（夹）名称就是描述。
- `split` 后旧 leaf 文件不保留、不归档；旧路径失效，相关路径必须更新。
- 没有 `pending`、没有等待用户批准的状态；认为不值得就不写。
- 只在目标 area 范围内读取/判断；不扫描全库，不搜索无关 scenario/kind。
- `source` 不可空；没有可追溯来源就不写。
- 允许记错，但后续必须能更正；宁可少记，不记多记错。
- 用户手改是权威：`expectedFingerprint` 不匹配时不得覆盖。
- 使用 `wiki` 表达事实；不要使用已废弃的 `cognition`。

## 规则文档

- [写作与语义提炼](rules/writing.md)：价值判据、kind 选择、`when`/`applies`/`body`/`source`。
- [记忆区树与演化](rules/evolution.md)：树布局、本地定位、update / split、命名、路径更新。
- [正例、反例与边界](rules/examples.md)：演化示例、纠错拆分、更新与跳过、反模式。

## 自检

1. 三条价值判据全部成立吗？不成立是否已经 `skip`？
2. kind 选对了吗？尤其是 `wiki` / `decision` / `convention` 的边界。
3. 目标路径是否在目标 scenario/kind 内？是否避免了全库搜索？
4. 同一语义区已有 leaf 时，是否选 `update` 而不是新开文件？
5. 是否真的需要 `split`？两个以上 child 是否都高内聚、都有独立 slug？
6. `when`、`applies`、`source` 是否来自证据，而不是编造？
7. 有没有把过程、日志、待办或临时状态写进长期记忆？
8. 如果用户刚改过文件，是否使用了最新 fingerprint，或已经放弃覆盖？
