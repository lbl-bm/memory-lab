# R8 离线堆路径排序实验

本机接受的默认排序仍是 R4 `bf4010c`。R7 `393b4e8` 保留条件性清理证据模式。预注册和历史失分归因见 `5b60ba2`，实验实现和新采集摘要冻结于 `9368183`。工作分支是 `feature/offline-retention-paths`。

两次独立采集各包含 58 个历史案例和 9 个新增浏览器案例，各有 30 个正目标。每次在同字节的 67 个案例中，R4 的 Hit@3 / Hit@10 为 13 / 14，R8 为 16 / 17，并列保守 MRR 增加 0.1000。新增两个正常预热案例各增加前三 3 项、前十 4 项。留出选择性释放案例还有 2 / 3 个额外非目标条目需要检查。两次均未达到替代默认排序的门槛。

[逐案对照](comparison.md) 给出全部对象名次、未命中和审查数量。[机器结果](results.json) 包含每个方法及目标的记录、逐案差值、资源和基线失败复现。[历史诊断](diagnosis.json) 区分目标入选、路径与证据缺口。[预注册](plan.json) 固定旧提交、预算、折算口径和留出集合。

## 单个案例

以下 PowerShell 命令从本工作树根目录运行。复现机器已通过本地 pnpm 缓存恢复依赖。浏览器使用在该机器上实际采集的 Chrome 158.0.8127.37，运行 CLI 的 Node 是 v24.13.0，playwright-core 是 1.62.1。Vue 2.7.16 使用先前批准并存于磁盘的发布包，采集器验证 tarball 的 SHA-512。新页面只加载内嵌的本地代码，所有网络请求都被拦截。

```powershell
node src/cli.mjs candidates --rank-retention --series runs/r8-primary/V4/series.json --output runs/one-default
node src/cli.mjs candidates --rank-retention --offline-paths --series runs/r8-primary/V4/series.json --output runs/one-offline
node src/cli.mjs candidates --rank-retention --cleanup-opportunity --series ../memory-lab-lifecycle-ranking/runs/r7-primary/D01/series.json --output runs/one-conditional
node --test test/offline-bound-path.test.mjs test/retention-ranking.test.mjs
```

V4 的第一个初次挂载对象在实际移除后停止响应并从最终堆消失；第二个对象继续响应，R8 排第 1。V5 以词法闭包保存接收者，R8 返回未知。评分端使用单独存放的对象 ID 和响应数组。分析 CLI 读取同一个 series 和它所引用的文件。未带登记或清理记录的新系列只有调用者声明的 isolate、根、阶段及选择预算。

## 全量同字节重放

十份历史清单及原始快照位于既有兄弟工作树；重放程序从原位置只读。当前实验的两份新清单及对应快照在 `runs/r8-primary` 和 `runs/r8-repeat`。[首采清单](frozen-primary.json) 与[复采清单](frozen-repeat.json) 含摘要。全量程序在每个案例执行前后验证所有输入字节，包括独立 oracle 的摘要。实际比较由四种 CLI 完成，其可执行文件从固定 Git 提交解包。每次调用的完整参数、退出状态和原报告都在对应评测目录下。

下面使用尚不存在的验收目录。测试目录显式限定到此工作树的项目测试，避免把 runs 中的基线归档再次发现为测试。

```powershell
$run = 'runs/recheck-r8'
New-Item -ItemType Directory -Path $run | Out-Null
node examples/offline-paths/diagnose.mjs "$run/diagnosis.json"
node examples/offline-paths/evaluate.mjs "$run/eval-history34" history34
node examples/offline-paths/evaluate.mjs "$run/eval-history56" history56
node examples/offline-paths/evaluate.mjs "$run/eval-history7" history7
node examples/offline-paths/evaluate.mjs "$run/eval-fresh" fresh runs locked
node examples/offline-paths/default-check.mjs "$run/eval-fresh" "$run/default-check"
node examples/offline-paths/baseline-tests.mjs "$run/baseline-tests"
$testFiles = (Get-ChildItem -LiteralPath test -Filter '*.mjs' -Recurse -File).FullName
node --test --test-concurrency=1 @testFiles 1> "$run/unit-tests.log" 2>&1
node examples/offline-paths/latency.mjs "$run/eval-fresh" "$run/serial-latency"
node examples/offline-paths/report.mjs $run $run runs
```

本轮实测的逐次 CLI 产物存放于 `runs/eval-history34`、`runs/eval-history56`、`runs/eval-history7` 与 `runs/eval-fresh`。全量测试 263 项中 261 项通过。一个有界边调度用例期望 path-found，实际返回 incomplete；一个 RxJS 谱系测试引用了提交中缺失的 scripts/rxjs-lineage-gc-control.mjs。用 R4、R7 和冻结 R8 的完整本地归档均复现这两项。三个未开启排序的默认 CLI 产出了相同的语义 JSON 和逐字节相同的 Markdown；134 次开启排序但未启用实验的 CLI 全部与 R4 的完整证据 JSON 一致，比较仅去掉每次运行的资源计量。

## 重新采集

以下命令生成新进程、新 ID 及新字节。保留上一节的原始冻结数据，选用 `recapture` 单独解释新流程结果。

```powershell
$new = 'runs/another-capture'
New-Item -ItemType Directory -Path $new | Out-Null
node examples/offline-paths/capture.mjs "$new/r8-primary"
node examples/offline-paths/capture.mjs "$new/r8-repeat"
node examples/offline-paths/evaluate.mjs "$new/eval-fresh" fresh $new recapture
```

本轮实际多付的取证输入是零字节。计算开销来自可选的阶段坐标索引、指定槽位复验，以及部分案例额外读取阶段堆。绑定函数里观察到的关系可以解释对象为何在该阶段仍可达。结束义务、预热规则及其他根因需要独立证据。公开库的版本用于复现实验工作负载，本实验中的持有由 fixture 设置。[Vue 实例事件 API](https://v2.vuejs.org/v2/api/#vm-on)
