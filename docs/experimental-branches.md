# 12 个实验分支的取舍与复核

主线保留两项面向使用者的改动。多个候选对象共用查询预算时，反向搜索逐条轮转。需要比较连续多次关闭后的持有证据时，可以显式启用 `--rank-retention`。此外，仓库保留局部释放动作的离线归因，以及独立持有者和 MemSafe 的回归用例。

本次整理基于 [v1.1](v1.1.md) 之后的主线。旧标签及其校验记录保持原样。旧分支里的全量工作树快照、堆、逐会话数据和旧版 CLI 不随本次整理重新发布。

## 每个分支做了什么

表中的实验数字来自各分支原报告。同一批输入的重复采集分开计数。表中“审查项”是需要查看的非目标对象或登记记录，不能直接换算成误报次数或时间。各分支是并行历史，不能把累计快照的结果相加。

| 原分支与提交 | 研究内容和主要观察 | 主线处理 |
| --- | --- | --- |
| `experiment/r04-browser-retention-archive` · `0e51168` | 按连续持有和持有者增长排序，并核对浏览器原始回调与接收者。两次受控采集各有 5 个正例，前三命中均从 0/5 到 5/5，负例前三审查项从 0 增至 3。 | 合入可选排序、监听器证据核对和测试。保留原浏览器版本限制。 |
| `experiment/r05-registration-review-archive` · `65ae9e6` | 把同一登记点的对象合并展示。新样本前三从 9 个对象变为 5 组，展开仍需查看 11 个对象。 | 不合入分组界面。展示行数下降未证明审查成本下降。 |
| `experiment/r06-dispatch-witness-archive` · `de77291` | 沿 jQuery 分发器查找业务接收者。新样本前三命中从 0/4 到 3/4，负例前三审查项也从 0 到 3。 | 不引入依赖特定分发器的通用提权规则。 |
| `experiment/r07-cleanup-ranking-archive` · `c4856d0` | 用清理动作凭据判断登记是否逾期。新样本命中 4/5，但上一组分发样本从 R06 的 3/4 降至 0/4。 | 保留反例。缺少清理凭据时不能据此排除路径。 |
| `experiment/r08-offline-paths-archive` · `620b3d1` | 离线复查数组、绑定回调和接收者。新增样本前三命中从 0/4 到 3/4，同时增加 6 个负例审查项。 | 不合入这套排序。R04 已覆盖独立登记所能确认的接收者。 |
| `experiment/r09-member-turnover-archive` · `20fc40f` | 比较同一持有者的成员更替。完整轨迹命中 5/5，也给正常预留对象相同优先级。 | 不用成员更替判定释放义务。 |
| `experiment/r10-fair-scheduling-archive` · `3849f15` | 让各目标轮流获得搜索机会。历史新样本前三命中从 3/8 到 8/8，负例前三审查项从 0 到 9。 | 仅取搜索调度修正，保留预算和最短路径证明条件。 |
| `experiment/isolated-edge-scheduler-archive` · `f192d3f` | 单独保存 R10 的调度器和测试。两个分支的 `src` 与 `test` 内容一致。 | 从这份较小的快照取一次代码，另加直接持有路径的短预算回归。 |
| `experiment/r11-r17-archive` · `a720941` | 研究双流程对照、候选选择、局部释放、动作归因、观测完整性、临时持有者恢复原状和任务终止回执。R14 两次受控采集的前三命中各从 1/6 到 3/6，需要检查的展开项从 23 到 15。 | 提取 R14 配对判断供离线复核。未接入默认提示。R16、R17 仍会把合法待机或后续导出对象排到首位。 |
| `experiment/memory-lab-closeout` · `5344ec0` | 汇总 R18 至 R20 的跨批次保留、主动排空和候选名额交换。R20 每批都挤掉一个真实异常，22 个正目标中前十命中仍为 10 个。 | 保留负面结论，不移植整套旧快照或替换默认排序。 |
| `experiment/memsafe-flow` · `3049bd1` | 包含跨模块 TypeScript 持有分析、编辑器生命周期、双持有者干预和请求对照。静态分析在 JupyterLab 已知组件的两版上均未作出判断。 | 核心 `flow.mjs` 与工具箱逐字节相同。补入跨模块测试和精确退订后的实际 Node 堆对照。 |
| `feat/controlled-node-experiment` · `21539cd` | 比较保留请求、仅删除目标和清空共享队列，要求其他请求继续工作。 | 已通过 `ff1db73` 进入主线，两个提交的 Git 文件树完全一致。保留[现有入口](../examples/controlled-node.json)。 |

## 如何使用合入的内容

### 逐条轮转的路径查询

[反向搜索](../src/candidate-paths.mjs)只在共享的正向搜索尚未解决所有候选时运行。旧主线一次可把 32 个边检查名额交给同一目标。现在每次检查一条入边后就换到下一个目标，各目标保留各自的搜索进度。最后一轮名额不足时按快照内的对象编号确定先后，返回顺序仍按调用方输入。预算耗尽时，不能证明最短的路径继续标为证据不足。

[短预算回归](../test/fair-path-scheduling.test.mjs)给两个目标共 4 个边检查名额。一个目标有大量弱引用，另一个由根直接持有。旧主线有一种输入顺序漏掉直接路径，新版两种顺序都找到。这个结果只验证调度行为。

### 可选的持续持有排序

```sh
node src/cli.mjs candidates --series <series.json> --output <output-directory> --rank-retention
```

也可在既有 `candidates --resource-run` 命令后追加同一选项。输入需要同一 V8 实例的身份声明、采集批次标识、根对象、基线和至少三次关闭检查点。提供复查快照时还会核对末次路径。详见[命令行测试](../test/retention-cli.test.mjs)。

[排序器](../src/retention-ranking.mjs)在已抽样的对象中检查重复持有和持有者增长。输出位于 `candidates.json` 的 `retentionRanking` 字段。没有启用该选项时不增加这个字段。缺少采集身份、路径不足或预算导致遗漏时，按证据保留未知。合法缓存也可能满足增长条件，`anomalyAssessment.status` 保持 `unknown`。

可选的 [listenerInventory 核验](../src/listener-witness.mjs)只接受原实验验证过的 Chrome 158.0.8127.37、对应 V8 版本与修订号，还要对齐采集批次、快照哈希和采集前后的登记清单。这个限制仅适用于该排序的监听器证据。它和工具箱修复覆盖检查的监听器采集各自独立。

### 局部归因与独立持有者

[R14 离线复核](../experiments/action-attribution/review.mjs)接受已核验且归一化的两组记录。两组使用相同构建、相同操作和独立会话，其中一组额外执行一次明确的释放动作。输入包括基线、挂载、三次关闭和复查。调用方式见[配对样例](../test/action-attribution.test.mjs)。缺少检查点、无法匹配回调或只有弱边时，结果保留未知。局部登记消失不能证明对象已回收。此模块没有接入正式判卷、覆盖提示或自然错误收集。

[独立持有者对照](../experiments/second-owner/run.mjs)在 Node 中精确注销回调，再核对导出登记表中的面板。任务已完成却遗漏清理时，面板仍在。任务未完成时，同样的存活状态有业务需要。删除已完成任务的那一个登记项后，面板回收，其他任务仍能响应。这个样本只验证合成生命周期。[MemSafe 测试](../test/memsafe-flow.test.mjs)另行检查模块间传递、错误键、别名和未知的任务边界。

## 本次复核

```sh
node --test --test-concurrency=4 "test/candidate*.test.mjs" test/fair-path-scheduling.test.mjs test/listener-witness.test.mjs test/retention-ranking.test.mjs test/retention-cli.test.mjs test/memsafe-flow.test.mjs test/second-owner.test.mjs test/action-attribution.test.mjs
node --test --test-concurrency=4 "test/*.test.mjs"
```

Node 24.13.0 下，相关测试通过 61/61。公开测试集通过 480/482。两项失败均为 Windows 创建文件符号链接时的 `EPERM`。未跳过测试或修改系统权限。

使用本地保存的[固定回归](../experiments/exit-regression/README.md)材料时，第一次隔离检出通过目录联接读取应用，源码映射缺失，B24 提示为 0/3。独立样本在相同脚本摘要下复现了此差异。改用原字节文件副本后，调度改动和加入排序后的两个版本均通过。每次都自动提出目标 3/3、主动提示 3/3，匹配监听器 9/9，上游修复版未触发。PrimeReact 原版识别 1/1，修复版未触发。合法缓存误报 0/3，对象池误报 0/2。78 条回放事件与自然样本分开。

本次没有改变源码映射的目录边界。通过目录联接读取应用仍可能缺少源码线索。回归使用同一批已知案例，不能估计一般误报率、一次修复成功率或成本收益。复核历史版本时请使用与原结果指纹匹配的代码。
