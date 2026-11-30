# R5 审查成本实验

**保留 R4。** 在冻结的 R4 主批和复采中，5/5 已知正例仍排第 1，但两套 7 个负例的前三、前十都仍需检查 3 条。工程师必须区分这些回调的独立释放责任。冻结样本没有证明一次业务操作能同时解除它们。实验仅位于本目录。生产 CLI、默认报告与 object rank 的源码沿用 `bf4010c`。[逐案对照](comparison.md) · [完整评分](results.json)

## 换持有者的 3 条线索

两份冻结 D05 的 3 个接收者各不相同。快照与原生登记共同显示它们使用同一 DOM 节点、同一事件和同一个绑定目标方法。登记了 5 个监听器后，首轮的回调转移到 window，原处剩 4 个，3 个满足 R4 的连续关闭门槛。R4 清单只含事件、捕获标记和原始回调 ID，没有登记调用栈或共同处置句柄。

F01 在两个新上下文中运行 **R4 原有的 transfer 函数体**。使用弱引用键记录实际登记位置，3 条入榜线索全部来自同一处 `qualityMount` 登记语句。此观察属于独立复采，历史对象没有补填来源。复采证实原示例有共同登记来源，仍缺少三者应一起释放的业务依据。

P01 与 P02 在相同 owner、事件、绑定函数和登记调用栈上各建立了两条独立订阅。两条均响应时，依次对单条订阅执行自己的清理操作，实际调用次数从 `[1,1]` 变成 `[0,1]`，再变成 `[0,0]`。P01 在最终复查前还移除一个较晚登记的回调，模拟同一登记来源开始收缩。仅按来源折叠在每案都只留下 1 个代表，两处独立原因只能单独分配到 1/2 个组。把两个子对象都当成组级命中会掩盖这一损失。[独立对照代码](workloads.mjs) · [实际干预采集](interventions.mjs)

## 分组的条件和成本

实验先运行固定 R4 CLI，再用独立命令读取其 JSON。每组保留代表对象、原始对象名次、完整逐阶段子证据、折叠数量和成组理由。原有对象全部保留。只有同一 DOM 所有者、事件和捕获标记下，观察到一次局部原生 AbortController.abort 动作实际移除这些登记，才允许折叠。发生于 followup 快照之后的观测按字节摘要、epoch、浏览器登记以及快照中实际存在的 AbortController 身份核对。无操作的对照、动作前后连续的清单、没有新增登记和重复句柄也是检查项。不同手工清理动作继续分别展示。共同处置动作只能说明观测到的登记可以一起解除，不能证明对象已被 GC、代码缺陷相同或寿命异常。[分组实现](review.mjs) · [含四份完整子证据的实测样本](example-group.json)

R5 两次正式采集各有 3 个正例场景、5 个独立标注和 6 个负例。每套的对象与组级一对一 Hit@3、Hit@10 均为 4/5，独立标注 MRR 均为 0.600。按每案首个正确目标计，均为 2/3、2/3 与 0.667。P01 的 7 个对象对应两个实测可分别解除的组，两条独立标注均为组代表。P02 的手工清理缺少受支持的联合动作，7 个对象逐项保留。候选对象数、首要检查数和展开后的对象数分别核算。

| 每套负例 | 前三对象 → 组 → 展开对象 | 前十对象 → 组 → 展开对象 |
|---|---:|---:|
| R3 的 7 个历史负例 | 6 → 6 → 6 | 9 → 9 → 9 |
| R4 的 7 个原始负例 | 3 → 3 → 3 | 3 → 3 → 3 |
| R5 全部 6 个负例 | 9 → 5 → 11 | 11 → 5 → 11 |
| 其中，4 个预留负例 | 3 → 1 → 4 | 4 → 1 → 4 |

正常换主 N01 和稳定长寿命 N02 均零入榜。未满的长期面板 N03 在实际销毁前保留 4 个入榜对象，销毁动作允许一个代表携带 3 个子项。先看组能节省初次检查，完整展开后这 4 个对象仍需面对。表中数量衡量审查项，未测量工程师工时。所有 70 次案例观测均有可用输出，异常判定均为 unknown。原 R3 两套每次 Hit@3 为 4/7、Hit@10 为 5/7、MRR 为 0.386。B01、B02 的原名次保持。R3 的 C01/C03 缺少可支持的历史路径。两套 R4 的候选遗漏与原报告一致。[样本范围、遗漏与耗时](comparison.md)

## 已测得的下一个覆盖缺口

J01/J02 使用公开固定发行的 jQuery 3.7.1，在离线上下文测试正常的 .on 与 .off 订阅 API。J01 是调用者未清理的已知对照，J02 是配对的正确清理。J01 的业务对象两次均已入选，但停在 `no-supported-strong-path`。两次第 5 个关闭点各有 1 个原生注册分派函数。库的事件表各有 5 个记录、5 个不同的应用回调，五者均未直接登记在原生表中。CLI 已找到从 document 的 jQuery 数据、事件表、数组记录、handler 至绑定接收者的字面路径。对该库内部的分派和释放规则做独立验证才有依据把它当作持有见证。J02 的指定对象两次都已释放，均零入榜。本实验没有将普通调用错误归为 jQuery 产品缺陷。[jQuery .on](https://api.jquery.com/on/) · [jQuery .off](https://api.jquery.com/off/) · [官方版本](https://releases.jquery.com/jquery/)

## 复现

在本工作树根目录执行。R4 基线为 `bf4010c`，协议与案例为 `667ca74`，实验聚合规则为 `b7e83eb`。后续只调整干预采集时序和评估工具。先导采集的业务调用发生在登记读取之间。正式采集把这些调用放在读数区间之外，确保其中只有被测动作。两套正式输入在计分前冻结。对象排序器没有接收标签、用例名、来源栈或干预预期。比较器在生成分组后才解析 oracle。见证及单一会话仍由调用者声明。[预注册方案](plan.json) · [正式主批摘要](frozen-primary.json) · [复采摘要](frozen-repeat.json)

```powershell
node examples/registration-review/evaluate.mjs runs/local-frozen-check frozen
node examples/registration-review/evaluate.mjs runs/local-new-check new
node examples/registration-review/summary.mjs runs/local-frozen-check runs/local-new-check runs/local-report
node --test examples/registration-review/review.test.mjs test/listener-witness.test.mjs test/retention-ranking.test.mjs test/retention-evidence.test.mjs test/candidates.test.mjs test/candidate-input.test.mjs test/candidate-completeness.test.mjs test/heap-semantics.test.mjs test/path-semantics.test.mjs
```

每次选择尚未使用的输出目录。历史数据从相邻 R3/R4 工作树只读读取，正式新数据位于 `runs/isolated-action`。可从新的目录独立采集并重放。库文件若已缓存只做完整性校验，浏览器用例阻止对外请求。

```powershell
node examples/registration-review/assets.mjs
node examples/registration-review/capture.mjs runs/my-fresh/review-primary
node examples/registration-review/capture.mjs runs/my-fresh/review-repeat
node examples/registration-review/evaluate.mjs runs/my-fresh-scores new runs/my-fresh
```

Node v24.13.0，Chromium 158.0.8127.37，Playwright Core 1.62.1。筛选预算每组最多 8 个对象，全局最多 16 组及 64 个对象。两个引擎视图共用同一份实际 CLI 报告，各次调用、退出码、磁盘上的完整子记录和耗时均保存在每个输出目录。正式验收包括 35 项相关测试、12 组默认报告等价对照和 3 个坏输入拒绝对照。[默认报告与拒绝记录](guards.json)
