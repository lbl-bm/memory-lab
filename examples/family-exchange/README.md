# R20 四席候选族交换

[一页决策](decision.md) · [54 对逐案打分、耗时与审查记录](case-results.md) · [逐席原排名](seats.md) · [机器结果](results.json) · [核验收据](verification.json) · [预注册](plan.json) · [新输入 SHA-256](inputs.json)

工作树为 `D:\Codex\2026-11-04\task\memory-lab-family-exchange`，分支为 `experiment/verified-family-exchange`。基线依次为默认 R4 `bf4010c` 和 R19 `2c1f593`。预注册提交 `f6927ed`，入口和独立工作流冻结于 `b60e4d3`，新采输入摘要冻结于 `d43c51d`。Node v24.13.0，Chrome 158.0.8127.37，V8 15.8.62.31。浏览器、依赖、相邻历史树和原始堆均已在该 Windows 主机本地。仓库只追踪源码、评测脚本、汇总报告和摘要。

## 入口与预算

局部交付必须在参考臂实际完成，目的端持久数据可独立读取；普通臂共同流程未产生该结果，兄弟的内容与响应同阶段相同。沿已解析的普通堆验证同作用域的确切强路径，歧义、相同原绑定点或在役第二持有者均保留 unknown。这项取证在初始候选入选前即可运行，每次成功交换先用了已有索引的 160–163 个探查、40 条后缀边。两个实 CLI 另在隔离输入目录只提供 12 份协议和堆文件，去掉场景配置、判分材料、采集报告后得到相同的入选、对象排名及图工作。实例 ID 是本会话图计算的输出，跨进程不匹配 ID。

仅对原 16 族、64 对象满额且接收者位于未选候补族的情形交换。按原 R4 候补族次序查现存有序成员索引，核验存续和原筛选标准。选原入选顺序最后一个恰好有四对象且不含受保护兄弟的族退出。新族占一席，另外三席按原有族次序轮流取其既存队列的下一对象，每族仍至多 8 席。无法凑足、预算耗尽或证据错误时保持原选择。排序函数及强边定义沿用原版。局部比较费用含入族物化保守上界，至多 4,096 并计入 200,000 限制。`methods.*.work` 区分局部工作与实际字面边读取。`ordinaryIO` 另报完整解析次数、字节、节点及边。新 A/B 原有 census 另分别读 2,439,865/2,443,889 个节点与 12,112,474/12,143,700 条边（各批合计）。两入口复用同一原有数据，这笔冷成本已计入墙钟。普通臂工具还逐采集报告记录实际 CDP 费用。候补初筛没有采集侧的全图查询。

## 样本、判分与审查量

- R19 两批各 18 对，原始 612 文件原字节回放。新邮箱两批各 9 对，306 文件在评分前冻结；18 个独立运行标识，交换左右接收者及运行顺序。
- 新流程使用页面内两个 MessageChannel 邮箱，IndexedDB 提交后才回 ACK，独立只读事务和第二个页面核对字节。对照包括正常排空、两臂自动交付、绑定位置冲突、其他合法消费者、内容不符、兄弟变化、压力缺陷和已清干净的压力队列。每个压力用例两臂各有 20 条公开 ACK。评分器另读 5 个普通堆，用原始属性边核验每条已确认旧票的同会话身份和持续归属。新工作流的 20 个受影响对象均进入分母；采集性能和目标盲评分分开记录。研究者将这项公开动作和兄弟校验接入本地夹具，未进行人类操作员计时或未经许可的真实页面测试。[Message ports 规范](https://html.spec.whatwg.org/multipage/web-messaging.html#message-ports)
- 每个合格局部归因的对象和每个独立核验的异常对象分别计分。物理监听差值本身不给分。合格但冲突的两项仍在 6 的分母，包括压力集中的全部 20 项在 22 的分母。并列以末位计，未命中 RR=0。firstConservative 为空表示没有已排名目标。R4 没有动作榜，记不可用；冻结 R19 在新来源上没有观测能力，仍记零命中。主消融对照是同一采集能力下的固定入口 `--active-release`。
- `cases[].change` 列出新增/挤出的每个对象、旧新保守并列区间、原无排名及全部进入/退出的路径键；`methods.*.expanded` 给原始行、人工判断、正常及未归因数量；交换审计额外按全部 8 项列出。summary 的正常路径以单个字面路径为单位，原始局部判断、交换身份、动作结果可能涉及同一个对象，不作去重推算人工节省。24 个串行冷进程交叉顺序执行；操作系统文件缓存未清空，峰值为工作进程数据。主批每例的首次运行也单独存档。
- 历史窗口依次为 R3–R12 的 288、R13–R14 的 42、R15 的 30、R16–R17 的 128、R18 的 72；含原窗口、延长窗口及引用同输入的历史投影。560 个窗口不得当作 560 次独立采集。全部比较原 R4 对象选择与排序摘要。历史条件方法不是 R20 输入时，保留其原证据和漏检，不将旧条件命中算成 R20 成绩。28 个历史投影缺内嵌堆摘要，使用原 R16 同系列 SHA 对应的单堆摘要校验后补跑。
- 每批新数据普通臂真实抓 72 个堆、留存 54 个，参考臂 0 个。局部采集两臂每批各 1,548 次 CDP 调用。逐臂采集墙钟、CDP 字节及峰值见 `costs`。档案内还保存了主批四种 CLI 的返回码、结果路径和摘要。

## 在原 Windows 主机复核

```powershell
Set-Location 'D:\Codex\2026-11-04\task\memory-lab-family-exchange'
$node = 'C:\Program Files\nodejs\node.exe'
& $node examples/family-exchange/verify.mjs
& $node src/cli.mjs candidates --series runs/a/pressure/usual/series.json --output runs/manual-review --rank-retention --four-seat-release runs/a/pressure/pair.json
& $node src/cli.mjs candidates --series runs/a/pressure/usual/series.json --output runs/manual-review --rank-retention --active-release runs/a/pressure/pair.json
```

首条命令复核所有 918 份配对输入、216 份主 CLI 输出、560 个历史窗口中的堆、24 个独立计时进程、精确对象增减、已提交引擎源码和最终报表摘要。历史原件分布在相邻的本地 `memory-lab-*` 工作树。每次 CLI 的 `candidates.json` 由实际入口写入新建的结果子目录。

再次评分原字节时，从空的输出目录开始。以下过程不覆盖既有报告。原始 archive、现成 `node_modules` 和本地原输入路径由同机复现使用。

```powershell
$replay = 'runs/replay-' + [guid]::NewGuid().ToString('N')
& $node examples/family-exchange/evaluate.mjs "$replay/scored" runs examples/family-exchange/inputs.json all
foreach ($part in 0..2) { & $node examples/family-exchange/history.mjs "$replay/history" $part 3 }
& $node examples/family-exchange/checks.mjs "$replay/checks"
& $node examples/family-exchange/isolate.mjs "$replay/no-oracle" "$replay/scored"
& $node examples/family-exchange/timing.mjs "$replay/serial" "$replay/scored"
& $node examples/family-exchange/report.mjs $replay "$replay/final" "$replay/history" runs
& $node examples/family-exchange/verify.mjs "$replay/final" runs "$replay/final/verification.json"
```

另作两次新采集时，实际浏览器重新分配堆 ID 和计时值。用这次采集自己的摘要评分，保存为独立产物。

```powershell
$fresh = 'runs/fresh-' + [guid]::NewGuid().ToString('N')
& $node examples/family-exchange/capture.mjs "$fresh/a" a
& $node examples/family-exchange/capture.mjs "$fresh/b" b
& $node examples/family-exchange/freeze.mjs $fresh "$fresh/inputs.json"
& $node examples/family-exchange/evaluate.mjs "$fresh/scored" $fresh "$fresh/inputs.json" new
```

定向测试通过 12/12，全量 289/291。全量沿用两项已有失败，分别是 R4 的高入度路径调度和缺少 RxJS lineage GC 控制脚本。已交付的独立调度修复在 `fix/isolated-bounded-edge-scheduler` 的 `54903ea`，本轮复核其两个文件与原修复相同，保留此前的 8/8 结果。十个失效回执对照的排序均回退；两个未启用排序的 CLI 样例与 R4 有相同 Markdown 字节及对象选择。
