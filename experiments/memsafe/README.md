# 可选 memsafe 实验　从视图实例追到另一模块的持有点

**结论**　跨文件合成回归通过。已知 JupyterLab 组件案例两版均弃权。静态提示可以缩小部分人工检查范围，这一轮没有证据说明它能在真实案例中选出可修复的责任边。当前没有理由据此追加引擎投入。

[事前计划](PLAN.md)和规则冻结于 `c36fad3`，基于 `72badad`。保留原有 [决策门槛](../decision/PLAN.md)、[组件证据](../undo-baseline/README.md) 和默认诊断。已知公开校准，零新增浏览器案例、独立保留案例或工具诊断。未运行 UI，没有重新采堆。

## 复跑和使用

在仓库根目录使用 Node 24.22.3、TypeScript 6.0.3，根依赖由 `pnpm install --frozen-lockfile --ignore-scripts` 准备。复跑七次独立 CLI 分析并验证外部交接只需一条命令。

```sh
node experiments/memsafe/benchmark.mjs
```

也可使用 `pnpm --dir experiments/memsafe benchmark`。若 pnpm 首次要求准备子目录，在有可写 pnpm store 时运行 `pnpm --dir experiments/memsafe install --offline --frozen-lockfile --ignore-scripts`。子目录没有新增依赖。产物位于命令打印的 `runs/flow-*/`。只复核随仓库保存的 [记录](evidence/review.json) 可运行 `node experiments/memsafe/verify.mjs`，也可在后面传入新的运行目录。复核会重新读取源码、阶段、已有工具结果和输入读量凭证，校验包与矩阵，不重新执行流分析。完整回归用 `node --test test/memsafe-flow.test.mjs test/memsafe-handoff.test.mjs`。

独立扫描的两种用法如下。第一条不给边界，第二条使用样例中明示的阶段。

```sh
node experiments/memsafe/cli.mjs scan experiments/second-owner/panel.ts
node experiments/memsafe/cli.mjs scan --stage experiments/memsafe/fixtures/stage.json experiments/memsafe/fixtures/view.ts experiments/memsafe/fixtures/store.ts
```

命令行文件参数只保留文件名。嵌套相对导入用 `scan --stdin`，传 JSON 对象，结构为 `{"sources":[{"path":"src/view.ts","text":"..."}],"stage":{"kind":"unknown","scope":"unknown","task":"unknown","durationMs":null,"settleMs":null}}`。不读取项目配置，不传真实身份、登记表名、目标方法、修复行或答案。阶段可来自实际边界观测或显式协议。缺少阶段时提示为未知。阶段是调用侧提供的条件，时间数值只记录，不用时长猜测是否结束。

## 规则内部

1. [project.mjs](project.mjs) 用 TypeScript Program 和 TypeChecker 在虚拟目录建立显式源文件及标准库的语义关系。相对导入解析到给定模块，再取别名的原始 symbol。仅处理 .ts，外部包类型不加载，语义错误会阻止提升。文件摘要和声明位置生成局部稳定的标识。标识只在本次源码版本内有效。
2. [flow.mjs](flow.mjs) 从顶层类实例方法、构造器或箭头属性的 this 出发，按调用上下文把实参对应到可解析的普通函数声明形参，由函数体提取写入与释放。跟踪 const 别名、表达式箭头对词法变量的捕获、导出的模块级 const 和一个直接字段。调用深度最多 6。没有按业务方法名或登记表名匹配。
3. 持有点只支持两类。其一是导出且初始字段为 null 的普通对象。其二是明确由标准库 Map 创建的模块常量，要求字面量字符串键。这个容器模型是人工选定的先验。分析器在隔离的内置 Map 上用两个键、两个初始状态探测原型函数的实际效果，并要求调用点解析到标准库声明。查询不能算删除，清空整表不能算精确释放。分析器不执行被检项目代码。自定义同名 API 不因此获得可信效果。
4. 仅在支持的正常控制路径内，匹配同一根和同一槽的删除或置空。支持顺序调用和简单 try/finally。分支、动态键、模糊接收者和无法解析的调用保留 unknown。作用域结束且任务已完成、只有一个候选类、确定的写入在已分析路径中没有配对释放时才提升为 possible-escape。它描述局部持有的可能性。活跃、延期、超时和缺失边界不提升。单个类也可能有多个实例，这条规则不能证明某个运行时实例的身份。
5. [packet.mjs](packet.mjs) 生成 `memsafe-handoff-1`。其中 projection 遵循已冻结的 [memsafe-v1 schema](../decision/memsafe.schema.json)，index 另存路径、行列、持有根、槽位、释放位置、具体原因和类型错误数。记录输入、索引、生产器及阶段摘要。每次只允许 12 文件、256 KiB 源码、64 条记录和每条 32 步，遍历检查 15 秒软期限和 50,000 次访问。基准运行器另限每个生产子进程 20 秒和 384 MiB V8 old space。超限终止，不把失败当零候选。

该原型没有通用跨函数返回值分析、完整控制流图、隐式副作用分析、回调调度模型或跨进程身份推断。只处理一部分语法，未覆盖的构造也可能根本没有记录。没有记录不能作为已释放的证据。类型错误与未解析依赖都会限制可用性。未测大仓库性能，不沿用旧扫描器的百万行数据。

## 实测矩阵

[运行器](benchmark.mjs) 只把各自的源码和阶段经 stdin 送进新进程。[准备逻辑](replay.mjs) 从旧记录投影完成情况，另行检验工具时间序列。表中 unknown 为未提升的提示数，局部已配对项另计。字节含索引和 JSON 排版。

| 输入 | 提升 | 配对 | 未知 | 字节 | 结果 |
| --- | ---: | ---: | ---: | ---: | --- |
| [本地已结束但外部漏删](evidence/packet-0.json) | 1 | 0 | 1 | 5836 | 第 17 行写入，调用方未在输入中 |
| [本地外部按时删除](evidence/packet-1.json) | 1 | 0 | 1 | 5836 | 与漏删包完全相同 |
| [本地合法延期](evidence/packet-2.json) | 0 | 0 | 2 | 5733 | 待完成时不提升 |
| [跨模块别名与闭包](evidence/packet-3.json) | 1 | 0 | 0 | 6685 | store.ts 第 7 行 |
| [同一 helper 再删同一键](evidence/packet-4.json) | 0 | 1 | 0 | 4609 | 第 8 行配对 |
| [JupyterLab 未修](evidence/packet-5.json) | 0 | 0 | 3 | 7042 | 无法证明持有根 |
| [JupyterLab 已修](evidence/packet-6.json) | 0 | 0 | 4 | 9050 | 无法证明对应清理 |

**首个反例来自原始本地样例。** 三组共用 [panel.ts](../second-owner/panel.ts)。只从已有操作的返回是否完成推导任务状态，不传策略名、目标存活、键是否存在或运行时对象 ID。漏删和按时删除的包都以 `5ec33d59d503` 开头且逐字节一致。[历史实测](../second-owner/README.md) 已知面板关闭后两组实际分别存活与消失。若直接把提示当诊断，会误报按时释放的一组。单独检查局部写入不能代替检查调用方的释放路径。

**跨模块受控回归。** [view.ts 第 5–6 行](fixtures/view.ts#L5) 的 this 经别名和重命名导入，传给 [store.ts](fixtures/store.ts#L3) 的形参，再经局部别名、表达式闭包和容器别名进入第 7 行。另一个合法槽保持不变。第 8 行精确删除的变体由运行器生成，只做静态回归。另测全面改名、同名无害接口、局部同名遮蔽、错误键、错误容器、批量清空、参数重绑定、条件释放和超时。所有测试都以局部证明边界为准。

**公开迁移弃权。** [JupyterLab PR #19370](https://github.com/jupyterlab/jupyterlab/pull/19370) 两版分别使用原始 ybinding.ts 和 yundomanager.ts，版本和 blob 沿用 [组件清单](../undo-baseline/manifest.json)。分析器看不到版本名、差异、对侧源码和评分答案。原文件含上游注释，作者也已看过修复，不能作为盲测。两版均给出已结束、任务完结、名义等待 3 × 35 ms，实际持续时间未测。只加载这两个模块和标准库，三个外部导入未解析，各有 17 项类型错误。

未修版第 69 行和已修版第 70 行均以 unresolved-owner 出现。实际 Map 属于事件参数的历史项，键为插件实例，超出导出模块根和字面量键的支持范围。修复版第 120 行只得到 unresolved-call。当前模型无法从事件关联到共享历史、证明两条栈的同一对象，或证明循环覆盖全部对应键。即使找到同一行也不给定位分。

## 相同的外部交接能证明什么

[handoff.mjs](handoff.mjs) 在分析工具之外读取已保存端点及可选包。两版各自重新核验 Memory Lab candidates 与 Meta unbound-object 的原五张堆读量记录，保持真实 baseline、三次返回和 followup 的顺序、哈希、动作、构建和预算。沿用的输入摘要前缀分别为 `e2206cb4f723` 和 `a5939b5d0790`。没有重新读取已清理的原堆。旧三堆 find-leaks 没有混入。

在同一版本、同一工具的外部读取器中，基础和附加条件共用相同源码、阶段、观察和已保存候选。唯一开关是 packetBytes。两种工具的附加条件读取同一份包，未修版摘要前缀为 `032ecc2ac30a`，已修版为 `55354253b9c1`。校验不同源文件、阶段、包、候选和用首次返回替代 followup 都会失败。摘要用于复核一致性，不构成加密隔离或独立盲测。

这验证了外部交接和弃权条件。旧端点只有 V8 ID 和部分路径，缺少从对象身份到源码写入的中立绑定。没有独立评估者实际选出责任行，没有新的引擎调用，原生 candidates 仍为 incomplete，Meta 补充模式的任务也不同。正式 C/D 诊断未运行，没有 Meta 原生集成或诊断收益结论。下一项关键证据是能由双方同样读取的对象身份、事件来源和存储位置绑定，并在保留正常同伴的条件下验证清理覆盖范围。

## 验收记录

在上述固定版本中，`pnpm --dir experiments/memsafe benchmark` 和 `node experiments/memsafe/benchmark.mjs` 各完成一次，两个结果目录逐字节一致。首次从子目录运行 pnpm 时默认 store 路径不可用，改用本仓库已有的可写 store 离线准备空依赖目录后成功。七个 projection 均通过 Python jsonschema 对冻结 Draft 2020-12 的校验。此校验为额外审计，运行器不需要 Python。两个 CLI 示例、`pnpm --dir experiments/memsafe verify`、`pnpm run check`、`pnpm test` 共 315 项测试、旧决策和组件证据的离线复核均通过。未提交原始堆。
