# R16 普通堆的强持有路径

保留 R4 `bf4010c`。在两种新浏览器工作流上，严格冷预算的 R16 每批 6 个正目标均未命中。显式遍历诊断每批把 4 个正目标排到独占第 1，也把 2 个确实会恢复工作的正常对象排到独占第 1。相同输入字节可同时满足终止和待机两种寿命约定，未通过预注册的采纳门槛。

| 每批新采指标 | R4、普通 R14/R15 | R16 严格 | R16 遍历诊断 |
|---|---:|---:|---:|
| 正目标候选召回 | 6/6 | 6/6 | 6/6 |
| Hit@1、Hit@3、Hit@10，各自 | 0/6 | 0/6 | 4/6 |
| 保守 MRR，未命中计 0 | 0 | 0 | 0.667 |
| 非目标对象 @1、@3、@10，各自 | 0 | 0 | 2 |
| 已有可展开的普通路径，其中非目标 | 140，134 | 140，134 | 140，134 |
| 额外目标路径 / 非目标路径 / 未决说明 | 0 / 0 / 0 | 0 / 0 / 14 | 16 / 8 / 8 |

每批 14 个窗口。每簇机制中，终止残留和带活跃兄弟的终止残留命中，未恢复原槽的真实残留漏检。活跃兄弟仍能完成工作。正常待机稍后实际重绘或收发消息成功。全部释放、仅弱引用、仅调试器持有均无新增排名。一次完整见证展开为目标的原工作槽、持续持有槽，以及同批释放对象的两个对应槽。诊断每批共新增 32 个展开项，严格模式新增 14 个未决说明。旧排序按实际输出队列计算审查量，新增同分层按可能出现的最大非目标数计算。每个候选和原始路径都可检查。所有业务异常判定均为 unknown。

[逐案指标和冷运行表](case-results.md) · [机器报告](results.json) · [输入和引擎复核收据](verification.json) · [冻结设计](plan.json)

## 开发样本和证据边界

Chart.js 4.5.1 的 C1 是应用在终止时漏调公开 `destroy()` 的已知对照。A 批在 teardown 后看到构造函数 #49139 的普通数据属性 `instances` 指向表 #54319，再由元素 0 指向图表 #142169。四个后续点均观察到这两条边。ready 时的工作数组 #92845 经包装对象 #129583 的 `widget` 属性也指向该图表，随 teardown 消失。C4 的已关闭图表和仍在重绘的兄弟图表共用表 #73023，分别占元素 0 和 1。兄弟的工作槽路径继续存在。C2 真正销毁后目标在末次堆中消失，C3 可逆卸载后实际复绘。另一批可按其独立 ID 重查。声明的根是原生节点，普通数据路径从这些根无法证明到达两个 JS 持有者，C1 保持未决。该检查使用独立评测标签定位历史对象，只用于开发诊断。原始弱边和不透明边数也随各阶段保存。[逐阶段本地证据](development.json) · [Chart.js 公开 API](https://www.chartjs.org/docs/latest/developers/api.html) · [4.5.1 源码](https://github.com/chartjs/Chart.js/blob/v4.5.1/src/core/core.controller.js)

实验从调用方声明的普通应用根开始，检查两跳的普通对象属性或元素槽，要求两个互异的持有者在 A 已存在。B 中两个同原型对象分别经过工作槽和另一集合中的槽。每个返回点及 followup 都要恢复 A 中原有的准确对象，同批兄弟要从 followup 堆中消失，同时目标的另一条原路径持续存在。原型连接只用于同次堆内的族相等判断。库名、构造名、实例顺序、目标标签和目标 ID 均不参与优先级。属性名和元素索引只用于在同一采集会话内核对同一槽。见证附在原 R4 顺序之后，同证据的新增对象按整个同分区间的末位评分。堆间的未观测时段可以发生解绑定或重绑，路径也可能有其他正常持有者。

## 新采和重放

两种工作流在实现冻结后独立采集两批。SVG 工作区以数组保存对象，实际改变并测量 SVG 图形。消息工作区以具名属性保存对象，实际通过 MessageChannel 收发并核对回应。每个窗口一个新 Chromium 进程，共 28 个新窗口、12 个正目标。两种活动都使用同一待验证的普通 JS 集合结构。结论仅覆盖这些应用夹具。每种机制的终止原字节另以待机约定评分一次，四个反事实的排序输出完全一致。实际晚于 followup 的重用在另行采集的待机窗口验证。反事实没有计入命中分母。

新采每个窗口有 baseline、active、三次 back 和 followup。每批两个调试器对照在释放唯一刻意保留的句柄后多采一次 GC 快照，共 86 份堆。弱引用对照在 followup 已看不到目标。新采完全使用普通臂，没有参考堆或监听器枚举。为了独立评测，采集器用短时句柄读取声明根和测试对象 ID，随后释放。排序器只接收普通根和堆序列，其输入不含行为结果、答案 ID 或预期寿命。进程连续性依赖调用方声明，摘要绑定实际字节。历史采集器可能曾经枚举监听器，旧样本这里只能声明评分时隔离了该输入。

每批另有 28 个旧窗口，包括 R3 全部 14 个原窗口、R12 Chart.js 的 C1–C5，以及 R13、R14、R15 各三个代表。开发和历史窗口合计每批 19 个正目标。普通 R4 与 R16 的 Hit@1/3/10 均为 1/19、4/19、5/19，MRR 0.1404。R3 单列为 1/7、4/7、5/7，MRR 0.3810。历史代表中的 9 个配对窗口另用原参考凭据，经真实 CLI 重放，每批 R14 命中 6/9、R15 命中 2/9，均独占第 1。R15 在原正式两批的 S3/T1/F1/M1 首位有原报告校验，当前代表重放含 S3。新工作流没有配对输入，历史有凭据的成绩单列。全部旧漏检计入原分母。

## 成本与默认输出

冻结预算为 16 族、64 个对象、每族 8 个对象，图工作上限 200,000，ABA 部分限 60,000。新采每窗实际包含 5–7 个候选族及 13–16 个对象。普通 R4 的原有堆解析、普查和共用索引是所有方法的基础成本。独立 CLI 的墙钟时间和 worker 峰值包含这些工作。冻结的路径预算计入原 R4 的路径搜索和 ABA 新增的图操作，不能描述为整套 CLI 对所有原始堆的总读数。

严格入口先只读最多 65,536 字节的活动堆文件头。新采单份 B 的节点和边共 217,593–221,123 条，已超过整个 200,000 上限，严格模式未解码 B。严格模式与 R4 搜索合计实际 50,586–50,671 图单位。遍历诊断做完 B 的节点目录并沿局部路径访问，按搜索计为 80,779–81,259 图单位。若把 JSON 解码实际材料化的 B 节点和边也计入，总量为 298,432–302,336，故诊断名次不属于预算内成绩。此记录计数不含 JSON 标点、字符串等解析工作。这部分开销已体现在进程耗时和内存中。

两批新采各有 338 次采集 CDP 请求，堆分块事件各约 351 MB。每窗采集墙钟 2.137–2.688 秒。单次 SystemInfo 资源采样的请求和响应另列。浏览器的常驻内存树为时点采样，峰值为单进程高水位。采集 Node 的峰值可包含同批早先采集。新窗口又在评分后单独轮换方法、逐个启动冷 CLI。28 个新窗口的冷运行中位数为 R4 1,036 ms、严格模式 1,064.5 ms、诊断 1,096 ms。三者的最高 worker RSS 分别为 128.7、130.0、129.2 MiB。操作系统保留正常文件缓存。逐案提供冷进程毫秒、worker 峰值、完整调用数与字节。默认路径和仅开启 `--rank-retention` 的六组对照均与 R4 的业务 JSON、Markdown 字节及退出码一致。完整 JSON 的资源计时单列。[逐案成本](case-results.md) · [采集与 CLI 收据](results.json)

## 在本机复核

在此工作树根目录运行。Node 24.13.0，Chromium 158.0.8127.37，V8 15.8.62.31。默认 R4 为 `bf4010c`，R14 归档评分器为 `3a6990c`，R15 基线为 `31b576e`。设计 `b5a163e`、算法及两个夹具 `8a6312d`、评分前固定两批摘要 `b397355`。物理解码审计和严格入口分别为 `20d8dd2`、`2c2a5c2`。原始堆保存在本机忽略目录 `runs/r16-a`、`runs/r16-b`。历史重放需要同级的原 Windows 工作树及其冻结输入。

```powershell
node examples/aba-ownership/verify.mjs
node --test test/aba-ownership.test.mjs test/retention-ranking.test.mjs
$stamp = Get-Date -Format yyyyMMdd-HHmmss
$series = 'runs/r16-a/svg-terminal-selective/series.json'
node src/cli.mjs candidates --rank-retention --series $series --output "runs/check-$stamp/r4-ordinary"
node src/cli.mjs candidates --rank-retention --aba-ownership --series $series --output "runs/check-$stamp/strict"
node src/cli.mjs candidates --rank-retention --aba-ownership --aba-traversal-diagnostic --series $series --output "runs/check-$stamp/diagnostic"
```

以下用同一批字节重放。评测器会核验原始摘要并为每个方法新开 CLI 进程。`report.mjs` 可沿用已经独立复核的 R3 补充对照、资源收据及测试结果。

```powershell
$prefix = "replay-$stamp"
foreach ($rep in 'a','b') {
  node examples/aba-ownership/evaluate.mjs "runs/r16-$rep" "runs/$prefix-new-$rep" $rep fresh
  node examples/aba-ownership/evaluate.mjs "runs/r16-$rep" "runs/$prefix-old-$rep" $rep history
}
node examples/aba-ownership/report.mjs "runs/summary-$stamp" runs $prefix
```

一次独立新采使用新的输出目录，`recapture` 模式仍核对冻结的程序构建、场景集合、预期分母和本次采集的实际摘要。它产生新的测量，不能替代对原字节的复核。

```powershell
foreach ($rep in 'a','b') {
  node examples/aba-ownership/capture.mjs "runs/recollect-$stamp-$rep" $rep
  node examples/aba-ownership/evaluate.mjs "runs/recollect-$stamp-$rep" "runs/rescore-$stamp-$rep" $rep fresh recapture
}
node examples/aba-ownership/suite.mjs "runs/tests-$stamp"
node examples/aba-ownership/cli-check.mjs "runs/default-$stamp"
node examples/aba-ownership/cold-cost.mjs "runs/cost-$stamp"
foreach ($rep in 'a','b') {
  node examples/aba-ownership/evaluate.mjs "runs/r16-$rep" "runs/archive-$stamp-$rep" $rep ordinary-r3
}
```

聚焦测试 13/13。全量 279 项通过 277 项。两个既有失败分别是高入度目标后的有界路径调度和固定 RxJS Subject 的 WeakRef 回归。R15 基线完整套件已有相同两项失败。下一项可区分的假设是用能跳过无关记录的有界读取器验证普通堆的局部数据槽；即使解决成本，同字节待机反例仍限制从路径推断预期寿命。
