# Evolution rules

## 1. 树布局

记忆区树只有一种结构：

```text
scenarios/<scenario>/<kind>/[.../<area-folder>]/<leaf>.md
```

- `scenario`、`kind`、每个 area folder、leaf 文件名都必须是 slug；`kind` 必须是六个 kind 之一。
- 一条 leaf 的路径就是它的身份。没有 project、features、records 层，也没有 id/title 字段。
- **leaf 是记忆记录**：一个最小高内聚记忆区的聚合；可以包含多条紧密相关的事实，但不是“一条事实一个 md”。
- **folder 是纯 scope 容器**：没有摘要、正文、index 或自己的记录。文件（夹）名称就是描述。
- 一个 leaf 只有一个 kind、一组 `applies`、一个清晰的语义主题。属于不同 kind 的内容必须落在不同的 kind 分支。
- 同一路径下不能同时存在 `foo.md` 和 `foo/`：`foo.md` 演化时就是变成 `foo/`，而不是两者并存。
- `split` 时旧 leaf 文件不保留、不归档；旧路径失效，新 child 路径替代它。
- 没有 per-fact id、没有 folder 摘要、没有 pending 状态。

## 2. 本地定位

只检查目标 area 附近的树：

- 目标 leaf 存在：读取它，并保留读取时的 `fingerprint`；
- 目标路径是 folder：不往 folder 写记录，只处理合适的 child leaf；child 不存在就新建；
- 目标 leaf/folder 都不存在：在选定路径新建 leaf，父文件夹由写入操作创建；
- 不调用全库 `list`/搜索，不浏览无关 scenario、kind 或 branch；pipeline 只给本地内容时，只使用这些内容；
- 如果目标 leaf 与 folder 同名冲突，停止并报给 pipeline，不要自行合并/删除。

## 3. 关系决策

| 情况 | 动作 |
|---|---|
| 候选不过价值门槛 | `skip` |
| 目标 leaf 不存在，且目标路径不是 folder | `write` 新 leaf |
| 目标路径是 folder，child leaf 不存在 | 在 folder 下 `write` 新 child leaf |
| 已有 leaf，候选是同一语义区的补充/修正/新边界 | `update` 该 leaf |
| 已有 leaf，候选属于它的独立子区，或该 leaf 已经跨多个子区 | 把该 leaf `split` 成 folder + child leaves |
| 已有 leaf，候选只是同一条内容的重复 | `skip`；只有确有新证据/边界/条件才 `update` |
| 候选是独立的新主题，并不属于这个 leaf | 不要拆这个 leaf；为它选一个新路径 |
| 候选需要不同 kind | 在对应 kind 分支新建/处理，不要混合进当前 leaf |
| 候选与 leaf 内容冲突且无法判定真伪 | `skip`，或向 pipeline 报不确定 |

同一语义区已经存在 leaf 时，不新开 `foo-2.md`、`foo-new.md` 或重复 leaf；走 `update` 或在必要时 `split`。

## 4. 什么时候需要 split

**触发条件**（满足其一，并且需要至少两个独立子区）：

- 当前 leaf 已经包含两个以上无法用一个 slug/主题概括的独立子区；
- 新候选引入一个独立子区，而当前 leaf 作为整体已经不能保持高内聚；
- 不同内容需要不同的 `applies` / `enforcement` 组合，无法放在同一 leaf 中；
- leaf 正文跨多个独立判断，超过参考线（约 300 汉字 / 一屏）后复查仍无法保持一个语义区；
- 后续候选继续落在某个 child，child 自身又出现子区（递归 split）。

**不是 split 理由**：

- 只是多了同一条规则的例子、证据、条件或边界；
- 只是正文变长了，但仍能用同一个主题/路径概括；
- 只产生了一个子区（merge/update 即可，不要为了变文件夹而拆）；
- 候选与当前 leaf 无关（应选其他路径，而不是拆它）。

## 5. split 操作

原 leaf：`.../<stem>.md`。split 后：

```text
.../<stem>/
  <child-slug-1>.md
  <child-slug-2>.md
  ...
```

- 至少两个 child；child slug 合法且唯一；
- 目标 folder 必须不存在；旧 leaf 必须有 fingerprint 保护；
- 组合旧 leaf 的内容与本轮候选，分配进 child leaves；**不要丢失实质内容**、不要重复堆放；
- 每个 child 都必须是一个高内聚 leaf，拥有自己的 slug、正文、kind 和 `applies`；
- 省略的元数据继承 parent：`when`、`applies`、`status`、`archive`、`author`、`created`、`source`、`supersedes`、`extra`；本轮候选可覆盖；`updated` 为 split 时间，`revision` 从 1 开始；
- 不生成 folder 摘要、index 文件或旧 leaf 归档；
- 旧 leaf 文件被移除，不保留为 retired/history 文件；
- 旧路径不再有效；新 child 路径替代旧路径。任何指向旧路径的引用必须更新；
- 失败时不要留下半拆分的 folder；pipeline 负责回滚/拒绝；
- child 以后可以再次 split，规则相同。

## 6. update 与 write

- `write`：只用于路径不存在的新 leaf；不要覆盖已有文件，不要写入重复内容；
- `update`：只 patch 目标 leaf。合并/提炼新内容，替换过时判断；不要简单追加原始文本；
- update 必须带读取时的 `expectedFingerprint`；
- 不要通过 update 更改路径、kind、scenario；路径/kind 的改变属于树演化，不在 update 中做；
- 如果 update 会让一个 leaf 混合多个 kind、多个子区或冲突的 applies，改为 split 或拆候选。

## 7. 用户编辑与冲突

- 用户手动编辑是权威；`expectedFingerprint` 不匹配时不得覆盖；
- 冲突时让 pipeline 重新读取最新内容并重新评估；不要盲目重试同一操作；
- 新证据与旧内容矛盾时：
  - 已确认新事实/新结论：更新相关 leaf，移除过时内容；
  - 是一次有代价的错误/教训：走 `correction` 分支，不要混进事实 leaf；
  - 无法确认：`skip` 并保留在任务上下文；
- 不要同时留下互相矛盾的多个 leaf 版本。

## 8. 命名

- 文件（夹）名即描述；使用小写 kebab-case slug（`a-z0-9` 与 `-`）；
- 名称描述一个语义区，不描述实现细节、日期、版本、任务编号或来源 id；
- 避免 `new`、`old`、`tmp`、`misc`、`stuff`、`-2`、`-3` 这类名字；
- folder 名沿用原 leaf 的 stem；child 名称是其更窄的子区；
- 同级不要有重复 slug；同一语义区只能有一个 leaf；
- 不使用标题字段；不要用中文/空格/点号作路径名。

## 9. 路径更新

“生长”就是重构：旧 leaf 变成 folder，child 路径是新的地址，旧路径失效。记忆中没有稳定 leaf id，也不保留旧 leaf 文件，因此：

- 写入完成后，所有指向旧路径的引用都必须更新到对应的新 child 路径；
- 当前 memory schema 还没有其他 memory-to-memory 路径引用，但 pipeline/上层必须把 split 返回的旧路径 → 子路径映射交给引用更新层；
- 不要用 `supersedes` 或 `retired` 状态替代“旧 leaf 不保留”的规则。
