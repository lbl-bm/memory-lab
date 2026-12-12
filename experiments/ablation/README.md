# 双视图生命周期消融

[实验报告与验收矩阵](REPORT.md) · [事前设计](PLAN.md) · [追加证伪的边界](FALSIFICATION.md) · [同三堆 Meta 对照](../triplet/REPORT.md)

已装好锁定依赖时，在仓库根目录用一条命令做完整主实验。

```sh
node experiments/ablation/run.mjs
```

每次运行都使用新目录，路径在输出第一行。依次启动 10 个隔离的 Node 进程，生成 34 份堆，逐阶段保存预测、执行本地干预、复读原始字节重算图，再生成 `results.json`、`paths.json`、`summary.json` 和终端分数。请保留至少 2 GB 可用空间。单个受控场景只做一次。保持正常的 jsdom 行为，不清空选择器缓存。使用本机 Yjs 副本，WebSocket 禁止连接。不会启动 Chromium、调用模型、改应用或执行线上修复。

### 首次安装

本轮使用 Node.js 24.22.3 和 pnpm 11.25.0，安装公开 npm 包才需要网络。两个实验工作区的锁文件包含对照版本。主仓库只需生产依赖，完整运行单元测试时去掉第一条安装命令的 `--prod`。

```sh
STORE="$PWD/runs/pnpm-store"
pnpm install --prod --frozen-lockfile --ignore-scripts --store-dir "$STORE"
pnpm --dir experiments/collaboration install --frozen-lockfile --ignore-scripts --store-dir "$STORE"
pnpm --dir experiments/provider-transfer install --frozen-lockfile --ignore-scripts --store-dir "$STORE"
```

### 单独重现额外反例

```sh
node experiments/ablation/run.mjs --next
```

这条命令在原有 L 之后打开另一个普通文档并继续编辑。它只复跑 Tiptap 的 8 个进程，增加 N 观察，产生独立的 36 份堆。它不能替代主实验。预测时间点和观测结果见 [补充矩阵](next-summary.json)。

### 无依赖离线核对

在仓库或解压后的证据包顶层执行。

```sh
node experiments/ablation/verify.mjs
node experiments/ablation/score.mjs
```

第一条命令核对两批记录、摘要、事前规则哈希、逐次预测、指令顺序、路径端点、身份和评分。第二条命令显示主实验与导出对照的分数。将 `results.json` 文件路径作为第二条命令的参数可以复读新采集。

- [results.json](results.json) 和 [next-results.json](next-results.json) 保存每组输入堆的字节数和 SHA-256、原始观察行、投影、决策、指令与最终评分用的弱身份账本。每份 `prediction-阶段.json` 的内容对应 `trials[i].stages[阶段]` 加一个换行。采集进程收到指令前已写入该文件。SHA-256 用于复核文件一致性，无法独立证明执行时间。
- [paths.json](paths.json) 和 [next-paths.json](next-paths.json) 是事后按确切身份补查的路径。边依次记录来源 ID、类型、名称或序号、目标 ID。只在同一个进程内比较 ID。路径中的声明根 1、V8 内部边和 jsdom 的实现都有限制。窗口包装器有多条等价路径。
- [summary.json](summary.json) 的 `matrix` 逐项列出预测、等待、干预和上游版存活值。两位依次代表接收对象和受影响对象，1 表示该弱引用仍能解引用。provider 的两位指同一个实例。`source` 保留可查的写入或注册帧，只有 `proposed` 为真的行才是策略推荐。`interventions` 给出实际验证与严格准入。`primary` 和 `exports` 分开计分。
- 每次完整采集末尾会用 [audit.mjs](audit.mjs) 重新读取全部堆并验证哈希和投影。离线包不含原始堆，只能重算决策和评分。V8 的布局、宿主缓存、GC 时机和包版本都可能改变复跑结果。保留未知与失败。
