# Windows 本地校准

复跑 Code - OSS、Handsontable 和 CodeMirror 5 的[定时器与回调身份回归](../experiments/timer-identity/README.md)，在仓库根目录运行 `.\experiments\timer-identity\run.ps1`。该入口单独锁定 Chrome 159.0.8154.59，需要本机上游缓存。下方命令仍使用自有校准原来的配置。

在仓库根目录用 PowerShell 运行。标准配置锁定 Node 24.13.0、pnpm 10.15.0 和 Google Chrome 158.0.8127.109。Chrome 不在常规位置时，在当前会话设置 `$env:MEMORY_LAB_CHROME`。版本升级后复制 standard.json 并调整版本，用 `-Manifest` 传入副本，两组必须共用同一份配置。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
.\windows\preflight.ps1
.\windows\run.ps1
.\windows\run.ps1 -Target node
pnpm.cmd run check
node --test test/config.test.mjs test/resource-observer.test.mjs test/controlled-experiment.test.mjs test/windows-calibration.test.mjs
```

默认运行本仓库已知校准。每轮对保留和清理两种策略分别关、开资源探针。每组独立启动带 sandbox 的无头 Chrome，使用临时配置和 127.0.0.1 随机端口。首页 → 打开编辑器 → 编辑 → 关闭 → 首页。每次回到首页都要求同伴还能响应。步骤允许在中间重复 edit。每次采样默认等待 150 ms、GC、再等待 150 ms、GC，gc 超过两次的部分在前面执行。actionTimeoutMs 限制页面操作，trialBudgetMs 是单组结束后的验收上限。单开关或单轮仅用于调试。

结果写到 runs/windows 下的新目录，命令打印 result.json 路径。失败返回非零，查看 reason 和最后一组 phase。浏览器不采集原始堆，临时截图和中间报告随本轮清理。只分享脱敏摘要。每组内 id 0 是活跃同伴，1 是首个暖机实例，其余按创建顺序编号。默认暖机 1 次、正式 3 次，故保留组应为 1–4，清理组应为空。两边都用 WeakRef 观察。开启探针时按对象身份关联事件目标、监听器和注册状态。registeredAt 和 removedAt 来自插桩处的调用栈，指向 windows/editor.mjs。它们不能证明完整堆引用链或清理责任。

node 入口沿用 examples/controlled-node.json 的独立参数、临时快照和清理逻辑，仅比较 Memory Lab 对象筛查与 Meta MemLab 候选数。新增 Node/SSR 场景可接入 protocol.mjs 的 workload，依次执行 request 暖机、begin、固定样本重复 request、finish、observe。适配器负责隔离、回收与资源清理。

MemSafe 默认关闭。后续按运行、对象、同伴、代际和结束事件保存业务事实，另存带来源的清理责任声明和独立评分答案。缺项标记不可验证，禁止用补丁补答案。比较新增正确事实，或同等正确性下准备、标注和采集的总成本。责任检查 SDK 另测发现时间、合法交接误报和接入维护成本。
