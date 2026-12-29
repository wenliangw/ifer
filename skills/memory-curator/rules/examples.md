# 示例与反例

## 例 1：一个 leaf 长成 folder（taste）

初始：

```text
scenarios/code/taste/code-development-norms.md
```

内容开始时覆盖一组代码开发规范。随着需求和架构迭代，规范中出现彼此独立的子区（组件、设计语言、工具、类型）。这时不是一个 leaf 里堆更多规则，而是把 leaf 演化为 folder：

```text
scenarios/code/taste/code-development-norms/
  component-development-norms.md
  design-language-norms.md
  tool-norms.md
  type-norms.md
```

- 旧文件 `code-development-norms.md` 被删除，folder 本身没有摘要/index；
- 各 child 继承 parent 的 taste/author/created 等元数据，按需要覆盖 `when` / `applies`；
- 四个 child 各自都是高内聚 leaf；
- 后续 `component-development-norms.md` 再出现子区时，继续演化：

```text
scenarios/code/taste/code-development-norms/component-development-norms/
  base-component-development-norms.md
  business-component-development-norms.md
  component-communication.md
```

这就是“每次生长都是一次重构”：路径变深，scope 变小，旧 leaf 不保留。

## 例 2：纠错按场景拆分（correction）

初始只有一个纠错 leaf：

```text
scenarios/code/correction/shared-type-mistake.md
```

后来同类误判在多个真实场景中出现，且处理方式并不相同，于是一个 leaf 失去高内聚：

```text
scenarios/code/correction/shared-type-mistake/
  service-a-boundary.md
  service-b-boundary.md
```

旧 leaf 删除；新叶子按实际场景命名。每个 child 各自说明：在什么条件下会犯错、代价是什么、以后如何避免。只有“多了一个同场景的例子”时不应该 split，而应该 update 原 leaf。

## 例 3：应该 update，不应该 split

已有 leaf：

```text
scenarios/code/taste/code-development-norms/component-development-norms.md
```

候选是“组件边界需要补充一条适用条件”，仍然属于组件开发规范这个语义区，`when` / `applies` 也不需要分叉：

- 动作：`update` 该 leaf；
- 把新条件并入现有正文，或替换过时的边界；
- 不新建 `component-development-norms-2.md`，不拆 folder；
- 使用读取时的 fingerprint，用户改过就先重新读。

## 例 4：应该 skip 的候选

以下候选都不应该写进长期记忆：

- “这次先不写测试”：本次任务临时决定；
  “今天的环境有点慢”：临时状态；
  “先试了 A，报错，然后试了 B”：过程流水账；
  把工具输出原文贴进记忆：原始日志；
  同一条组件规范已经在同一个 leaf 中：重复；
  “以后应该重构一下”：没有可读路径的待办/承诺；
  拿不准 kind 的模糊感受：留在任务上下文。

`skip` 是正常结果，不是失败。

## 例 5：kind 选择

- “提交前必须跑 pnpm check”：`convention`（约束行为，不需要解释原因）；
- “选择 pnpm：workspace 需要跨平台一致的依赖解析，yarn 在 CI 上不稳定”：`decision`（要推翻它需要先知道原因）；
- “这个仓库用 pnpm workspace 管理 packages”：`wiki`（项目事实）；
- “把共享类型放在 API 层导致循环依赖，这是错误理解”：`correction`；
- “用户认可：错误文案先写可恢复动作，再写原因”：`taste`；
- “查 NODE_OPTIONS 是否被外层 shell 污染时，先打印父进程环境”：`tool`。

一个候选混合了“事实 + 为什么选它”时，拆成不同 leaf/操作；不要把同一个 leaf 写成混合 kind。

## 例 6：split 失败/冲突

- 读取时 fingerprint 是 `A`；用户手动改过文件，当前是 `B`：不能覆盖。pipeline 重新读取并重新判断；
- 目标 folder 已存在：不要覆盖或合并 folder；把它当作已演化区域，继续在 child 上判断；
- 只有 1 个 child、slug 重复、slug 非法、目标 folder 与 leaf 冲突：不要 split；返回不确定/`skip` 或修正计划。

## 反模式

- ❌ 一条事实一个 md。
- ❌ 同一个语义区出现 `foo.md`、`foo-2.md`、`foo-new.md`。
- ❌ folder 里放 `index.md` 或摘要文件。
- ❌ split 时保留旧 leaf 作为 retired/archive/supersedes 归档。
- ❌ 给每条事实分配 per-fact id。
- ❌ 把 `id/kind/title/scope/scenario/project` 写进 frontmatter。
- ❌ `pending` / 等待批准状态。
- ❌ 为了“完整”把执行过程、日志、待办写进记忆。
- ❌ 全库搜索、扫描无关 scenario/kind。
- ❌ 跳过 fingerprint 保护覆盖用户编辑。
- ❌ 仅仅因为正文较长就 split；split 的根因是语义分叉。
- ❌ 混合不同 kind 到一个 leaf；`wiki` 不是事实以外内容的垃圾桶。
