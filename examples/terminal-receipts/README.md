# R17 终止动作、消费者需求与同会话堆路径

**保留 R4 默认排序。** 在两个受控的浏览器生命周期中，R17 的作用域诊断能在原预算内把终止后残留的对象排到首位。一个真实的正常后续导出也获得相同名次。最终保守入口保留 R4 顺序，将已核实的路径和未决原因单独列出。

| 每批 | 正目标 | Hit@1 / Hit@3 / Hit@10 | 保守 MRR | 非目标 @1 / @3 / @10 |
|---|---:|---:|---:|---:|
| 主批普通 R4、R14、R15，及兼容 R16 | 6 | 0 / 0 / 0 | 0 | 0 / 0 / 0 |
| 主批 R17 保守 | 6 | 0 / 0 / 0 | 0 | 0 / 0 / 0 |
| 主批 R17 作用域诊断 | 6 | 4 / 4 / 4 | 0.667 | 0 / 0 / 0 |
| 加入两个正常导出的 R17 作用域诊断 | 6 | 4 / 4 / 4 | 0.667 | 2 / 2 / 2 |
| 加入正常导出的 R17 保守 | 6 | 0 / 0 / 0 | 0 | 0 / 0 / 0 |

两次新采分别有 20 个主窗口，6 个正目标均已进入 R4 候选。每种机制各命中一个终止遗漏和一个带活跃兄弟的终止遗漏。另一个确实残留的目标缺少可核对的来源凭据，仍计为漏检。主批每批原有 658 条可展开的非目标候选路径。作用域诊断额外产生 10 条不同的非目标证据路径，包括真实释放对象之前的工作路径和其他持有者的边。计入所有不同见证和每个未提权决定后，每批新增 34 项展开内容。加上两个正常导出后，非目标证据路径增至 14 条，诊断共新增 38 项展开内容。逐案表也给出保守入口的完整展开量。[逐案排名与成本](case-results.md) · [机器报告](results.json) · [复核收据](verification.json)

## 证据如何联结

调用方执行普通自动化工作流。第一种用 AbortController 管理实际响应事件的订阅，终止时在同一原生接收者上核对 signal 的状态转换，另行检查事件停止送达。第二种用 WritableStreamDefaultWriter 实际写入，等公开的 close() 和 closed 两个承诺完成，另行核对底层 sink 已关闭。第二种机制在评分器冻结后才评分。工作区的活跃视图持共享 Web Lock，正常退役动作释放视图的锁并尝试取得独占锁。独占锁由业务操作本身申请，关闭采集探针时执行相同操作。已有共享消费者和排队请求由浏览器返回的 held / pending 实际行独立核对。[DOM 终止语义](https://dom.spec.whatwg.org/#aborting-ongoing-activities) · [Streams 标准](https://streams.spec.whatwg.org/) · [Web Locks 标准](https://www.w3.org/TR/web-locks/)

回执含动作实例、作用域、原生接收者、构建、来源、会话、阶段和快照摘要。它不含待排序的包装对象 ID、目标标签、候选名或业务容量。候选由原 R4 入选。CLI 复用已在普查过程中建立的索引，先在首次返回工作区时，从声明的表、普通数据槽、原生接收者和作用域对象独立确定包装对象。随后在 back2、back3 和 followup 重查完全相同的槽位与对象，并逐一核对其直接入边。弱边单列，其他来源或不透明边均阻止提权。两次采集交换使用的槽位。来源和同一进程是调用方声明，摘要与适配器代码版本只能核对观测的一致性。

共享使用尚存、后续申请排队、正确终止后另有直接持有者、原槽已重绑、实际操作尚未完成或来源缺失，均无新增名次。正常待机的原生操作随后仍成功，活跃兄弟继续收事件或写入，排队消费者也在准许后实际使用了内容。真实释放的对象在独立评分用的末次堆中消失。每个临时接收者句柄在下一次快照前释放。unfinished 窗口记录了自动化请求，原生终止调用尚未执行，后续工作仍可完成。已经调用 close()、底层关闭承诺长期挂起的窗口本轮未实测。

同一个表中留下的普通数据仍然可以被不使用协作锁的消费者读取。额外冻结的反例在末次堆之后才执行导出，并实际将保留内容写入可读输出。到末次堆为止，动作、原生完成、独占锁和精确持有路径均满足原假设。四次把原遗漏窗口的完全相同堆和回执字节按另一种合法寿命评分，作用域诊断均给第 1。另四个独立浏览器窗口验证了真实导出。前四次反事实只校验可区分性，未重复计入分母。输入不能独立证明所有后续消费者都经过同一把锁。保守入口将这种情况列为 `future-use-through-same-store-unresolved`。前列和展开审查均保留原口径，业务异常及唯一根因仍然未知。[附加反例的事前记录](scope-limit.json)

## 资源和历史

新工作流只有普通的五份快照。首个 back 是操作已建立、用户回到总览的检查点，之后才执行终止或待机。每批 20 个窗口的探针开、关各自产生 100 份堆。开启回执每批另有 180 次 CDP 调用和 96 条实际锁记录。A、B 批回执请求分别为 35,354 和 35,362 字节，响应分别为 20,469 和 20,473 字节。采集墙钟中位数分别从 1,874.5 到 1,902.5 ms、从 1,860 到 1,866.5 ms。探针开关为同构工作流的独立新采，业务表现和末次对象存活单独核对。

上限为 16 族、64 个对象、每族 8 个、200,000 总路径与新增图工作。主批实际为 12–16 族、28–41 个对象。每窗新增 0–839 图单位，同原路径搜索合计为 50,240–51,160。执行时从共享路径预算预扣局部读取、二分定位、比较和候选联结上界。另有回执读取以及对原有堆读取的字节做 SHA-256 的 CPU 成本。完整普通堆普查是各引擎的共同成本。独立预加载器按实际文件读取和 JSON 解码计数，报告给出每窗的字节、节点和边，评分见证单列。冷计时逐进程串行，轮换方法，沿用操作系统文件缓存。40 个主窗口的冷 CLI 中位数为 R4 965.5 ms、R17 保守 982 ms、作用域诊断 981.5 ms，三者最高 worker RSS 分别为 112.1、115.9、115.8 MiB。浏览器 RSS 为进程组时点采样和单进程高水位，采集 Node 的高水位可包括同批先前窗口。[成本、审查项和逐目标名次](results.json)

R16 的四个同字节待机反事实先用于冻结消融设计，它们没有新的终止回执。最终 CLI 对全部 84 个旧窗口逐字节重放，候选集合与原排名均相同。每批 42 个旧窗口共 25 个正目标，Hit@1/3/10 为 1/25、4/25、5/25。旧配对结果保留原分母，R13 和 R15 的 S3 另在原 R14/R15 配对入口实跑，两批共八次。新窗口只采普通臂，没有配对参考输入。全部 52 次回执消融保留，包括物理阶段重复导致排名前拒绝，以及仅 JSON 字段排列变化的有效回执。[冻结计划](plan.json) · [两批输入字节摘要](inputs.json)

## 本机复核

在 `D:\Codex\2026-11-04\task\memory-lab-terminal-receipts` 的 `experiment/terminal-receipts` 分支运行。基线为 R16 `7844673`，R4 默认是 `bf4010c`。预注册 `3c64e41`，两种工作流及初版实现 `96f0176`，计量冻结 `fcaba27`，正式评分前输入锁定 `1611e53`，额外消费边界预注册 `40d527a`。完整原始堆仅存于本机的 `runs`。正式采集与评分使用本机既有的 Node 24.13.0 和 Chromium 158.0.8127.37。

```powershell
node examples/terminal-receipts/verify.mjs
node --test test/terminal-receipts.test.mjs test/retention-ranking.test.mjs
$stamp = Get-Date -Format yyyyMMdd-HHmmss
$s = 'runs/a-on/abort-omission/series.json'
node src/cli.mjs candidates --rank-retention --series $s --output "runs/recheck-$stamp/plain"
node src/cli.mjs candidates --rank-retention --terminal-receipts --series $s --output "runs/recheck-$stamp/guard"
node src/cli.mjs candidates --rank-retention --terminal-receipts --terminal-scope-diagnostic --series $s --output "runs/recheck-$stamp/diagnostic"
foreach ($rep in 'a','b') {
  node examples/terminal-receipts/evaluate.mjs new $rep "runs/recheck-$stamp/scored-$rep"
  node examples/terminal-receipts/evaluate.mjs history $rep "runs/recheck-$stamp/old-$rep"
}
node examples/terminal-receipts/report.mjs "runs/recheck-$stamp/rebuilt" runs
node examples/terminal-receipts/verify.mjs "runs/recheck-$stamp/rebuilt" runs
```

重新采集时使用新目录。完整重放旧集还需要同级 R14 引擎归档、R15/R16 和历史冻结工作树。下列命令生成新的原字节、开关收据和对应成绩，不覆盖已交付输入。

```powershell
$fresh = "runs/recollect-$stamp"
foreach ($rep in 'a','b') {
  foreach ($flag in 'on','off') {
    node examples/terminal-receipts/capture.mjs "$fresh/$rep-$flag" $rep $flag
  }
}
node examples/terminal-receipts/freeze.mjs "$fresh/inputs.json" $fresh
foreach ($rep in 'a','b') {
  node examples/terminal-receipts/evaluate.mjs new $rep "$fresh/scored-$rep" "$fresh/inputs.json" $fresh
}
```

聚焦测试 11/11，全量测试 283 项通过 281 项。两个既有失败分别是高入度干扰后的有界路径调度、固定 RxJS Subject 的 WeakRef 回归。
