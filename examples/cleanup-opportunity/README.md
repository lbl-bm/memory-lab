# R7 已完成清理机会的对象排序实验

**保留已接受的 R4 排序 `bf4010c`。** R7 在两次独立留出采集中各命中 3/4 个正目标，6 个正常案例的前三和前十均有 0 条需审查对象。R4 是 0/4 和 0 条，R6 是 4/4 和 9 条前三、12 条前十。R7 通过了“有实际完成证据时”的实验门槛。全部旧样例及新样例一起计分时，它仍丢失 R6 找到的部分正目标，全量替换门槛未通过。[逐案对照](comparison.md) · [机器可读结果](results.json)

## 同一批字节上的效果

两次采集分别计分。下表中，分子分母和保守 MRR 在两次采集中都相同。保守 MRR 将每个对象放在其证据同分区间的最后一个位置，未命中计 0。

| 范围和版本 | Hit@3 | Hit@10 | 保守 MRR | 正常案例数 | 正常前三 / 前十 |
|---|---:|---:|---:|---:|---:|
| 10 个 R7 留出案例，R4 | 0/4 | 0/4 | 0.000 | 6 | 0 / 0 |
| 同组，R6 | 4/4 | 4/4 | 0.875 | 6 | 9 / 12 |
| 同组，R7 | 3/4 | 3/4 | 0.750 | 6 | 0 / 0 |
| 全部原始与新案例，R4 | 13/26 | 14/26 | 0.372 | 35 | 18 / 23 |
| 同组，R6 | 22/26 | 23/26 | 0.660 | 35 | 36 / 47 |
| 同组，R7 | 17/26 | 18/26 | 0.526 | 35 | 18 / 23 |

每份新留出集的 4 个正目标均已入选。R7 在流取消后错误保留回调的 L01、仍有活动兄弟的 L03、同一回调双登记的 L06 上各找到一个目标，都是独占第 1。L08 实际执行了相同类型的处置，但采集流程没有提供调用凭据。R6 将该对象排第 1，R7 在原分母中计 0。留出正案例中，R6 前三还含 8 条非正标签对象，前十含 13 条，R4 与 R7 均为 0。计数覆盖所有可见对象行，独立登记另有身份核对。

88 组历史案例×采集组合读取 R3 至 R6 原始文件。两版基线逐例与 R6 归档的完整有序对象列表摘要核对一致，R7 在原字节上逐例复现 R4 的完整顺序。旧数据没有完成凭据。J01、H01 的两个标签和 H02 的存续标签是每份历史采集相对 R6 的 4 个真实损失，原有 X01 等漏检也保留在分母内。新 L08 使每次采集相对 R6 的损失合计 5 个对象。旧 H06 和旧 J01 都缺乏清理时机记录。

## 清理动作与路径怎样绑定

实验 CLI 为 `candidates --rank-retention --cleanup-opportunity`。采取单个中性接口。应用作用域本就有可调用的 `dispose` 和一个同代、供调用方使用的 `finished` Promise。每个 jQuery 登记的业务 `event.data` 指向它，两个真实回调均读取该路由上下文。采集器调用实际的方法对象，记下接收作用域、被调用函数和返回 Promise 的堆身份。它用 CDP 的原生 Promise 内部状态观察调用前的 pending 及 settle、末次关闭、复查时的 fulfilled。方法脚本的字节摘要与该作用域普通属性指向的实际堆函数核对。清理凭据中没有预期释放、案例编号、目标接收对象标签或异常结论。分析器仅对业务脚本计算字节摘要。[采集器](collector.mjs) · [证据校验与排序](../../src/cleanup-opportunity.mjs) · [CDP Runtime.getProperties](https://chromedevtools.github.io/devtools-protocol/tot/Runtime/#method-getProperties)

清理窗口绑定浏览器 PID、V8 isolate ID、target ID、文档 loader ID 和捕获 epoch。每个采样点的前后状态一致，并与该阶段快照 SHA-256 及 CDP 原生登记清单一致。R6 既有的固定版本解析器核对 jQuery 3.7.1 的脚本、原生分派函数和私有事件数组。R7 在处置之前直接从堆中枚举属于该作用域、该代的所有独立登记。只有当同一份完整事件数组中至少有一个同作用域旧登记消失，另一个原登记的记录 ID、应用回调、接收对象和后缀路径跨 settle、最终关闭、复查持续一致时，才提升对应对象。被移走的具体登记也在 JSON 中列出。所有满足条件的对象属于同一证据档，保留每条匹配记录，随后展示所有 R4 原有对象。异常判定 116/116 均为 `unknown`。

开发样例关闭 DOM 面板，调用真实 `remove()` 并运行清理。留出的另一种生命周期使用 `ReadableStreamDefaultReader.cancel()`，底层源运行真实取消回调。业务 Promise 等到取消及其异步清理完成再兑现。普通应用缺陷样例有意只解除计量回调，遗漏交付回调，真实事件仍能触发它。正常处置解除两项，事件响应为 0，接收者在复查堆中消失。这些是本地已知应用行为，使用真实 jQuery 和浏览器 API，适用范围限于已验证的普通直接登记。[业务样例](workload.mjs) · [WHATWG Streams 取消语义](https://streams.spec.whatwg.org/#default-reader-cancel)

## 独立登记与边界

| 控制 | 复查观察 | R7 |
|---|---|---|
| D03 / D04 | 仍挂载的登记继续响应。异步处置虽已开始并解除计量回调，完成 Promise 在复查仍 pending，之后真正放行才停止响应 | 均 0 条 |
| L03 | 两个同时存活的兄弟用同一 DOM 所有者。已关闭作用域和活动作用域各响应一次 | 只有关闭作用域的对象第 1 |
| L04 / L06 | 同一个函数在两个命名空间分别登记。L04 解除 A 后只剩 B 响应。L06 两项都响应，但只有 A 经过清理 | L04 为 0。L06 对象第 1，证据只匹配 A 的原记录 |
| L05 | 交接后沿用相同所有者、事件、命名空间、回调、作用域和已兑现的同一 Promise，产生新的登记实例。确认交接后实际解绑，响应归零 | 旧凭据给新登记加分 0 |
| L07 / L09 | 一例仅处置另一作用域。一例保留同一个登记，重挂载使完成 Promise 换代 | 均 0 条 |
| L10 | settle 时清理仍 pending，后来完成并实际释放 | 0 条 |

以上身份和行为在两次采集中独立核对。另有 12 个实际 CLI 反例，覆盖跨进程或 epoch、错误快照、前后状态变化、迟到调用、不同返回值、错误方法来源、错误作用域，以及将已兑现状态和真实身份套给仍活动的兄弟。均未加分。18 对兼容性检查覆盖普通 CLI、仅启用 R4 排序及显式启用 R6 分派实验。Markdown 逐字节相等，JSON 去掉动态资源字段后相等。35 项相关回归测试通过。[保护性对照](guards.json)

## 成本与限制

- 每份留出集抽查 420 个对象，三版均选中全部 4 个正标签，选中组内另有 215 个对象因预算省略。28 份新报告都标记为 `incomplete`，三版在全部 116 份输入上各有 50 份部分报告。排名只对抽查范围有效。默认预算为每例 16 组、每组 8 个、最多 64 个对象。未选组内总数未枚举。
- 主批和复采各设置 10 对开关取证控制，独立于排序分母。20/20 对控制的标签在 8 个快照阶段的生存情况相同，20/20 的事件响应、释放结果和登记更替也相同。取证仅在短暂的 CDP 对象组中读取对象。每次测量 GC 和快照之前已释放这些引用，证据端只保存原始数值、状态和摘要。两组均使用相同的堆分析器及独立评分探针。有限采样无法测量两个阶段之间的精确回收时刻。
- 每组 10 对控制的附加计量均为 900 次 CDP RPC 和 32,592 字节完成证据。主批取证代码耗时 1.327 秒，复采 1.372 秒。主批总采集时间开 / 关为 29.283 / 28.549 秒，复采为 30.228 / 27.814 秒。主批新 14 例的 CLI 总时间 R4 / R6 / R7 分别为 19.276 / 19.427 / 21.136 秒，复采为 19.221 / 19.348 / 21.082 秒。并行运行会影响墙钟数据。[逐例成本](observer-cost.json)
- 调用侧采集身份仍为声明。引擎校验脚本字节和身份一致性，调用方法与 Promise 所代表的业务边界仍依赖可审计的调用方代码。这里的 PID 是浏览器进程，文档上下文另由 V8 isolate、target 和 loader 绑定。原生 Promise 状态取自实采 CDP 前后读数。这一 V8 版本测得的普通堆边本身无法区分示例中的 pending 和 fulfilled。源于同一作用域的登记也可能有分别约定的寿命。
- 缺乏完成记录、scope 被 GC、作用域换代、只登记了一项且没有可证的同范围释放、核验失败或超预算时，均无法获得新优先级。只有完成信号而缺少早期登记身份也不能补全旧证据。采集范围为本机 Chromium 158.0.8127.37、V8 15.8.62.31 和官方 minified jQuery 3.7.1 普通直接事件。公开库自身的缺陷和真实页面未知泄漏均未在本轮验证。

## 复现

工作树为 `D:\Codex\2026-11-04\task\memory-lab-lifecycle-ranking`，分支为 `feature/completed-cleanup-ranking`。R4 基线 `bf4010c`，R6 留存实验 `8299c11`，R7 预注册 `cd06d4f`，打开留出评分之前冻结的引擎 `df268ed`。Node v24.13.0，Playwright Core 1.62.1。评分器从三个指定提交分别导出真实 CLI。8 批历史输入加 2 批新流程输入共 928 张排名用快照、1,302 个有摘要的文件，逐例在三版本运行前后核对。新数据与旧字节重放在报告中独立标记。[预注册方案](plan.json) · [同字节重放记录](replay-check.json)

从工作树运行下列命令，每个输出目录使用新名称。评分器会读取相邻 R3、R4、R5、R6 工作树已有的本机快照，正式评分用本分支冻结清单。

```powershell
node examples/cleanup-opportunity/evaluate.mjs runs/check-history34 history34
node examples/cleanup-opportunity/evaluate.mjs runs/check-history56 history56
node examples/cleanup-opportunity/evaluate.mjs runs/check-fresh fresh
node examples/cleanup-opportunity/observer-cost.mjs runs/check-cost
node examples/cleanup-opportunity/guards.mjs runs/check-guards runs/check-fresh
node examples/cleanup-opportunity/summary.mjs runs/check-history34 runs/check-history56 runs/check-fresh runs/check-cost runs/check-guards runs/check-report
node examples/cleanup-opportunity/evaluate.mjs runs/check-fresh-repeat fresh
node examples/cleanup-opportunity/verify.mjs runs/check-fresh runs/check-fresh-repeat runs/check-report runs/check-replay.json
```

单例可直接走正常 CLI。预算有限时它会返回退出码 2，并提供可评分的抽样结果。

```powershell
node src/cli.mjs candidates --rank-retention --cleanup-opportunity --series runs/r7-primary/L06/series.json --output runs/check-L06
node --test test/listener-witness.test.mjs test/retention-ranking.test.mjs test/retention-evidence.test.mjs test/candidates.test.mjs test/candidate-input.test.mjs test/candidate-completeness.test.mjs test/heap-semantics.test.mjs test/path-semantics.test.mjs examples/registration-review/review.test.mjs
```

重新采集时，使用相邻 R5 工作树已缓存且核验完整性哈希的 jQuery 文件，不需要联网。新捕获的堆身份及字节来自新的浏览器上下文，复查新清单时显式使用 `recapture`。所有原始快照均存放在本机 Git 忽略目录。

```powershell
New-Item -ItemType Directory -Path runs/recollect
node examples/cleanup-opportunity/capture.mjs runs/recollect/r7-primary on
node examples/cleanup-opportunity/capture.mjs runs/recollect/r7-repeat on
node examples/cleanup-opportunity/capture.mjs runs/recollect/r7-off-primary off
node examples/cleanup-opportunity/capture.mjs runs/recollect/r7-off-repeat off
node examples/cleanup-opportunity/evaluate.mjs runs/check-recollected fresh runs/recollect recapture
node examples/cleanup-opportunity/observer-cost.mjs runs/check-recollected-cost runs/recollect recapture
```
