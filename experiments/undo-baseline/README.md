# P06　销毁视图之后，撤销历史里还剩谁

**JupyterLab 真实组件在 Node/jsdom 里复现了这条保留关系。** 三个旧视图在基线时均正常使用。每次销毁并替换其中一个，未修版有 1、2、3 个失效视图继续存活，修复版为 0、0、0。两个版本都成功注销了监听器，分歧来自文档级历史中以插件为键的选区记录。只删 undo 一侧的键，目标仍然存活。

这是 [公开 PR #19370](https://github.com/jupyterlab/jupyterlab/pull/19370) 的已知答案校准。仅验证共享文本上的插件和视图，Notebook 移动单元格、整页 SPA、真实浏览器布局和跨端协作仍待验证。[原清单](../decision/REPORT.md) 保留原始状态。新增这一条组件复现后，八个选题中 P01、P02、P03、P06 有组件或包级校准，P04、P05、P07、P08 仍是候选。**浏览器准入 0，独立保留 0，投入判定仍缺证据。**

[冻结计划 406c1cd](PLAN.md) · [版本、动作和预算](manifest.json) · [封存摘要](evidence/seal.json) · [分析记录](evidence/predictions.json) · [隔离的观测与路径](evidence/observations.json) · [评分](evidence/review.json)

## 复跑

仓库根目录，Node 24.22.3，pnpm 11.25.0。首次准备依赖用 `pnpm install --frozen-lockfile --ignore-scripts` 和 `pnpm --dir experiments/undo-baseline install --frozen-lockfile --ignore-scripts`。正式运行只读本机代码与依赖。

```sh
pnpm --dir experiments/undo-baseline benchmark
```

命令会输出新的 `runs/undo-*/` 目录。串行执行两个版本的采集、无快照行为对照、八次真实工具调用和独立复核。临时构建、快照和完整工具输出在结束时清理。首次运行可预留约 1 GiB 临时磁盘空间。每次运行有自己的对象 ID、耗时和 SHA-256，跨进程只比较角色与行为。复核新结果用 `node experiments/undo-baseline/verify.mjs runs/undo-实际目录名`。

仅复核随仓库提交的小文件可运行 `pnpm --dir experiments/undo-baseline verify`。负测试用 `node --test test/undo-baseline.test.mjs`。复核会重算版本、证据摘要、动作、路径关系、工具输入、控制与评分，不能从摘要恢复原始堆或重新解析完整报告。完整复现请用 benchmark。结果中的 completed 只表示校准流程按预期结束，单项工具可以返回不完整结果。

## 怎样隔离责任

原样保留 [未修版](https://github.com/jupyterlab/jupyterlab/blob/cfc5f63ac7348cbbda751d6a022297141ce4b0e3/packages/codemirror/src/extensions/yundomanager.ts#L69)、[合并版](https://github.com/jupyterlab/jupyterlab/blob/738dbb182c197f545e49ad9ca07e563e313017f1/packages/codemirror/src/extensions/yundomanager.ts#L120) 的 `packages/codemirror/src/extensions/yundomanager.ts` 和两版相同的 [ybinding.ts](upstream/ybinding.ts)。[setup.mjs](setup.mjs) 对照 Git blob 后打包，只有插件源码换版。对应的上游 Yarn 锁文件标识和版本列在 manifest，局部依赖用独立 pnpm 锁固定。CodeMirror view 6.39.14、state 6.5.4、Yjs 13.5.49、lib0 0.2.65、esbuild 0.24.0、jsdom 26.1.0。未构建整套 JupyterLab。上游 [BSD](upstream/LICENSE-JUPYTER) 与 [MIT](upstream/LICENSE-Y-CODEMIRROR) 许可随附。

[采集器](capture.mjs) 建立一个 Y.Doc、一个 Y.Text、一个共享 UndoManager 和四个真实 EditorView。三份待替换的视图和同伴的光标初始在 1。同伴往 abc 追加 X 和 Y，撤销 Y，分别留下一个 undo 和 redo 项。再打开一个未写过选区历史的晚到视图。jsdom 缺少 Range 布局接口，两版都使用空矩形列表和零尺寸矩形。没有伪造历史、插件、视图或回调。

1. 采集 baseline，标识插件、视图、管理器、栈、历史项、Map 后立即释放 inspector 的对象组。
2. 三次把一个旧视图的选区移到 2，检查两条监听器和 tracked origin 存在，再执行 destroy。逐个核对回调身份已移除、原视图 DOM 已断开、tracked origin 已删除，随即挂同文档替代视图。第一次同时关闭晚到视图。每轮检查四个视图均已连接且文本为 abcX。
3. 每轮采 back，第三轮销毁前另采 target，第三轮返回后另采 followup。每个检查点均做三次 35 ms 等待和显式 GC。保留 WeakRef 作为外部身份检查。另起干净进程各跑一次不连接 inspector、不采堆的行为对照，除堆和调试 ID 外的观测一致。它仍有 WeakRef 和断言。
4. followup 之后先只等待和 GC。再对第一个旧插件逐个尝试删除两条键，每步都等待、GC 和检查其余视图。固定顺序为 undo 再 redo。修复版没有待删键。最后通过真实同伴执行 redo、undo、追加 Z、undo、redo，核对其他视图同步。

| 检查 | 未修 | 已修 |
| --- | --- | --- |
| 基线合法持有的插件与视图 | 三组加同伴，均有两个键 | 相同 |
| 关闭后存活的原视图，按三次返回 | 1 → 2 → 3 | 0 → 0 → 0 |
| followup 和只等待对照 | 三组仍在，晚到视图已释放 | 三组与晚到视图均已释放 |
| 删除第一组 undo 键后 | 键数由 2 到 1，插件与视图仍在 | 无键可删，目标已释放 |
| 再删第一组 redo 键后 | 插件与视图均消失，第二、三组仍在 | 无键可删，目标已释放 |
| 活跃同伴及替代视图的文本 | abcXY → abcX → abcXZ → abcX → abcXZ | 相同 |
| 活跃同伴的选区 | 五次均为 1 | 相同 |

**探测通过。** [评分侧](evaluator/observe.mjs) 在 baseline、back 3、followup 三张堆上逐条核对强边与身份。未修版第一组实测路径如下，数字是本次同一 V8 进程的对象 ID。

```text
UndoManager@294387
  undoStack → Array@387385[0] → StackItem@307803.meta → Map@308387.table → @310547[5] ─┐
  redoStack → Array@387387[0] → StackItem@307799.meta → Map@308397.table → @310541[5] ─┴→ plugin@302939._view → EditorView@297837
```

Map 存储槽来自 V8 internal 边，真实 `meta.has(plugin)` 和删除结果另做交叉核对。切边后检查 WeakRef 和实际键，没有再采堆。三组是基线已有对象逐步失效，不能解释成新分配三个对象。

**源码责任经已知修复核实。** [YUndoManagerPluginValue._onStackItemAdded 第 69 行](upstream/before.ts#L69) 把插件自身写成键，[第 46 行](upstream/before.ts#L46) 的字段通向视图。[原 destroy 第 101–105 行](upstream/before.ts#L101) 已成功注销监听器和移除 origin。[修复后第 114–120 行](upstream/fixed.ts#L114) 对写过选区的插件遍历两个栈删除自身键。此处只干预一位退出者，保留历史和同伴。结果支持双栈清理在本次操作下有效，未验证反向删除顺序、所有编辑器或唯一可行修法。

**上游修复后复跑通过。** 两版各一组采堆和一组无堆对照。上面三项来自评分侧已知答案校准。没有任何分析臂独立提出或验证源码修复。

## 工具究竟看到了什么

[运行器](run.mjs) 先固定两版各六张堆的 SHA-256 和动作摘要，再给独立工作目录复制匿名输入。工具命令只接收输入、必要的时间序列信息和运行参数。源码包、映射、人工契约、运行观察与静态提示均未额外提供。先封存精简预测，再由评分器打开观测并核对。原始堆可能含脚本和采集器字符串，分析进程也没有文件系统级保密隔离，此流程不能用于宣称盲测。

- A 是 Meta MemLab 2.0.6 的 find-leaks 默认与 selected-js-objects 两个预设，使用 baseline、target 3、followup。两个模式读到了三份文件，前两份只观测到从头读取的 1 MiB 与 16 MiB 片段，最后一份可核验完整字节。不能把部分读取说成分析失败，也不能称与 B 同输入。
- B 是未改动的 Memory Lab 0.1.0 `node src/cli.mjs candidates`，需要 baseline、back 1、back 2、back 3、followup。另加 Meta `analyze unbound-object --snapshot-dir` 单独验证五文件输入。二者每版都按相同首次出现顺序完整读过这五份堆，逐文件字节和 SHA-256 匹配。B 重读 back 3，Meta 补充模式每份完整读三次并另读前缀。没有用第一次返回代替 followup。
- B 追踪基线后出现的存活群组。Meta 补充模式检查基线已有对象的 retained size 变化，按最后大小排序，CSV 最多 20 项，没有给出边。两个问题不同。C 和 D 所需的新 memsafe 均为 unsupported，未启用旧规则。
- 每个进程外限 120 s、分析 worker 的 V8 old space 512 MiB、输出管道上限 8 MiB。B 另有 60 s 内限和最多 64 个实例，两次均返回 2、incomplete。其他命令退出码均为 0。统一只读展示顺序前 20 个端点，检查前三，原始输出格式与内部预算仍不同。
- [读量计](read-meter.mjs) 只跟踪输入目录中匿名文件的对应 Node readFile 和连续读操作。完整读取及前缀在运行时分别校验。统计含重读和测量开销，不能当作物理磁盘流量。耗时仅含工具子进程和读量计，不含采集与判分。报告字节来自 leaks.txt、candidates.json 或 CSV，不能折算成 Agent 时间、token 或轮数。

| 五文件顺序 | 未修 SHA-256 前十位 | 已修 SHA-256 前十位 |
| --- | --- | --- |
| baseline | 57aa2a6919 | bc5dcd4fd2 |
| back 1 | 220e572776 | 5c844701cd |
| back 2 | 73cea1a867 | e3e7c079cb |
| back 3 | 7c925fddca | 9e312eb2a5 |
| followup | 7d1d90b86e | 56a00628e0 |

每格按未修 / 已修排列。完整命令、输入摘要、所有读量、输出摘要和端点在 [predictions.json](evidence/predictions.json)。

| 入口 | 唯一输入 B | 观测读取 B | 子进程 ms | 报告 B | 输出端点 |
| --- | ---: | ---: | ---: | ---: | ---: |
| A 默认 | 70483288 / 69561405 | 123253121 / 120975365 | 9580 / 8822 | 94 / 94 | 0 / 0 |
| A selected-js-objects | 70483288 / 69561405 | 123253121 / 120975365 | 9887 / 8371 | 9216 / 6104 | 11 / 8 |
| B candidates | 117504708 / 116316175 | 141111402 / 139729333 | 13167 / 11994 | 1100160 / 1066352 | 64 / 64 |
| Meta unbound-object | 117504708 / 116316175 | 436400204 / 432834605 | 21889 / 21418 | 1169 / 1152 | 20 / 20 |

未修版按退出顺序列三组首次出现名次。横线表示在本次核查范围内未见。路径出现只表示途经插件 ID。

| 入口 | 插件直接端点 | 视图直接端点 | 插件作为路径中间点 |
| --- | --- | --- | --- |
| A 默认 | — / — / — | — / — / — | — / — / — |
| A selected-js-objects | — / — / — | — / — / — | — / — / 3 |
| B candidates，部分结果 | — / — / — | — / — / — | 1 / 6 / 7 |
| Meta unbound-object | 13 / 11 / 12 | 15 / 14 / 16 | 无路径输出 |

前三名均没有直接命中目标。补充模式在更长列表中确实找到了六个相关端点。B 与 A 扩展模式较早经过某个目标，均未据此给出双栈清理位置。评分范围内没有直接列出活跃同伴。修复版仍有其他候选，它们的真值和误报率未知。两版各一组，结果仅供诊断，无法判定引擎优劣。

## 旧堆和后续准入

[限定范围的来源检查](provenance.mjs) 仅查看原七类目录的元数据、文件名和大小。[当时记录](evaluator/provenance.json) 覆盖 248 份文件，包含副本。88 份有明确 node-v8-jsdom 报告条目，38 份早期返回只按相同 Node 进程标识及时间序列对应，104 份有 Node 记录并匹配 jsdom 消融计划与阶段，6 份有 jsdom 事件适配器及采集代码摘要，12 份为复制的返回序列，标签中的摘要能对应原 jsdom 报告。没有来源能证实 Chrome 和回环界面采集。未重读 248 张大堆，上轮对 30 个输入的[单独校验](../decision/evaluator/audit.json)仍保留。若旧目录仍在，运行 `node experiments/undo-baseline/provenance.mjs` 可重新盘点当前状态，干净检出没有这些临时文件。

保持 [2bb6e60 准入门槛](../decision/PLAN.md)。8–12 个合格浏览器案例覆盖至少 3 个项目，至少 4 个独立保留案例来自至少 2 个项目。每版三次独立会话中至少两次一致，所有重复均不得引入新误报或损坏正常功能。两个保留项目至少多出两项前三源码定位并验证安全修复，或在正确源码覆盖和安全修复均不降低时配对诊断时间中位数减少至少 25%。先独立验证新 memsafe 的共同输入和消融，再讨论机制归属。P06 下一步需在获准的隔离回环浏览器里证明实际单元格移动触发相同销毁和历史关系，同时验证活跃单元格、内容及选区。即使通过，它也只属于公开校准。
