# R9 成员更替与旧成员残留

本工作树保留 R4 的默认排序。预注册提交为 `c84b968`，实现及两次新采集的输入清单冻结于 `22bddc6`。R4 `bf4010c`、R7 `393b4e8` 和 R8 `3c3db2b` 都由固定 Git 提交解包。R7 使用原有的清理证据开关。R9 运行于独立分支 `feature/retention-member-turnover`，原始堆留在本机的 runs 目录。

每次新采集有 17 个案例，保留同样的 5 个正目标。前缀上的 R9 和 R8 结果相同。完整轨迹上，R8 将 1 个正目标排入前三，R9 将 5 个正目标全部排到第 1。正常预留的两个接收者也都被排第 1；按相同字节比较，纯负例的前三和前十均额外产生 2 个审查项。两次采集均未通过正常审查量门槛。留出 B 族的两个正目标由未命中升至第 1，同时合法预留的 B3 也由未入榜升至第 1。

[全部逐案结果](comparison.md) · [机器可读对照、证据与成本](results.json) · [预注册与完整标签定义](plan.json) · [首采摘要](frozen-primary.json) · [复采摘要](frozen-repeat.json)

## 单案验证

以下命令从本工作树根目录运行。前缀与完整轨迹属于同一进程的同一批对象。CLI 仅接收原有的 series、调用者声明的身份与根、快照路径、阶段及对象预算。业务容量、淘汰动作、授权预留、响应和正负标签均在独立评分侧。阶段复验沿用 R8 已支持的绑定接收者路径。

```powershell
node src/cli.mjs candidates --rank-retention --member-turnover --series runs/r9-primary/B2/prefix.json --output runs/one-b2-short
node src/cli.mjs candidates --rank-retention --member-turnover --series runs/r9-primary/B2/full.json --output runs/one-b2-long
node src/cli.mjs candidates --rank-retention --member-turnover --series runs/r9-primary/B3/full.json --output runs/one-b3-long
node --test test/member-turnover.test.mjs test/offline-bound-path.test.mjs test/retention-ranking.test.mjs
```

B2 和 B3 在业务要求上分别是错误残留和合法预留。排序使用的集合身份、进入和离开成员、绑定回调及存活接收者的观测结构一致。独立 CDP 记录在每份快照采集后取得，临时对象组在下一份快照前释放。评分端核对完整批次成员、离开阶段、替代成员和目标所在持有者。真实 GC 后仍存活但已换到另一持有者的 Q4/B4，以及接收者相同但回调重绑的 Q7/B7，均没有继承旧路径的更替分数。

## 重放冻结数据

本机实际使用 Node v24.13.0、Playwright Core 1.62.1、Chrome 158.0.8127.37。Vue 2.7.16 的三个旧流程复采案例沿用已缓存的发布包和 R8 工作负载。采集页面封锁外部请求，所有新场景均为本地控制的常规浏览器活动。历史 134 个案例的旧输入在原目录只读，12 份历史清单核对 R8 已提交的 SHA-256。新流程每次独立采集 221 份物理堆，含独立评分用的目标堆。程序在每次比较前后校验清单中所有文件的摘要。实际 CLI 参数、退出码与原报告均在对应评测目录。

在现有两份新采集上，使用尚未创建的输出目录。重新计时会产生新的耗时及内存读数。

```powershell
$out = 'runs/replay-r9'
New-Item -ItemType Directory -Path $out | Out-Null
foreach ($part in 'history34','history56','history7','history8','prefix','full') {
  node examples/member-turnover/evaluate.mjs "$out/eval-$part" $part runs locked
  if ($LASTEXITCODE -ne 0) { throw "Evaluation failed for $part" }
}
node examples/offline-paths/default-check.mjs "$out/eval-full" "$out/plain-check" ../memory-lab-offline-retention-paths/runs
node examples/member-turnover/compat.mjs "$out/eval-full" "$out/flag-compat" runs
node examples/member-turnover/qa.mjs "$out/qa-complete"
node examples/member-turnover/latency.mjs "$out/eval-full" "$out/serial-latency" runs
node examples/member-turnover/report.mjs $out $out runs
```

原运行的评测目录是 `runs/eval-history34`、`runs/eval-history56`、`runs/eval-history7`、`runs/eval-history8`、`runs/eval-prefix`、`runs/eval-full`。全量分片可并行执行；独立计时在其完成后串行运行，首采与复采反转方法顺序。重新生成逐案表可直接读取已落盘的六组 CLI 产物、采集成本、串行计时和测试结果。

```powershell
New-Item -ItemType Directory -Path runs/rebuilt-r9 | Out-Null
node examples/member-turnover/report.mjs runs runs/rebuilt-r9 runs
```

## 独立复采

新目录会产生不同进程、对象 ID、快照和摘要。原始 R8 的 A3、V3、V4 始终保留在 history8。新流程的 E1、E2、E3 使用对应原工作负载，从相同的五步前缀继续到第 17 步。前缀与完整窗口共用七份实际快照，包括第五步静置复查。完整窗口再增加固定的五份快照。评分报告分别列出额外读取的字节、GC 和采集时间、评分方的成员核验时间及分析 CLI 的运行成本。

```powershell
$cap = 'runs/other-capture'
New-Item -ItemType Directory -Path $cap | Out-Null
node examples/member-turnover/capture.mjs "$cap/r9-primary"
node examples/member-turnover/capture.mjs "$cap/r9-repeat"
node examples/member-turnover/evaluate.mjs "$cap/eval-prefix" prefix $cap recapture
node examples/member-turnover/evaluate.mjs "$cap/eval-full" full $cap recapture
```

实测项目全量 267 项中有 265 项通过，专项 14 项全部通过。有界路径调度用例原本期望 path-found，实际返回 incomplete；另一个 RxJS 谱系用例依赖缺失的 scripts/rxjs-lineage-gc-control.mjs。这两项在 R4、R7、R8 和 R9 的固定归档均可复现。

## 指标解释

所有榜单均按对象计。R9 保留 R4 排序前缀及 R8 已排入的每个对象，加入成员更替所支持的对象。相同批次数按并列区间末位计算保守 MRR。负例计每个可见对象，混合例计每个非目标对象。未选、已选但未排、被采样预算省略、无有效路径与进程无结果分别记录。原 R8 缺失的词法和原生链继续按原分母计分。每组 8 个对象、最多 16 组、每案最多 64 个对象的上限沿用原值。R9 复用 R8 实际读取的边槽，额外保存的成员身份最多 8,192 个。成本表按实测计时列出五次追加 GC、堆采集、哈希与独立成员取证。第 6 至 17 步单独的业务执行墙钟增量未拆出。两次快照之间的离开又返回仍有歧义。所有案例的异常判定均为 unknown。
