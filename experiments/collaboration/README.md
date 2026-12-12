# 协作编辑器生命周期实验

后续评测另见 [相同三份堆的比较及 provider 迁移](../triplet/REPORT.md) 与 [复跑步骤](../triplet/README.md)。下列命令继续使用原来的多点数据。

[实测报告](REPORT.md) · [评测设计与变更顺序](PLAN.md) · [公开案例、提交和源文件校验值](cases.json) · [首证据](first-evidence.json) · [共享文档](results.json) · [单例属性](slot-results.json) · [单边查询](cut-results.json) · [延迟导出](export-results.json)

## 复跑

在仓库根目录使用 Node 24 和 pnpm 11。根目录的锁文件包含 Meta MemLab 2.0.6，实验子目录单独锁定 Tiptap、ProseMirror、Yjs、jsdom 和离线分词器。两个实验均使用独立 Node 进程，按案例串行执行。无需外部应用、网络协作服务或模型 API。

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm --dir experiments/collaboration install --frozen-lockfile --ignore-scripts
pnpm --dir experiments/collaboration verify
pnpm --dir experiments/collaboration benchmark
pnpm --dir experiments/collaboration benchmark:slots
pnpm --dir experiments/collaboration benchmark:export
pnpm run check
pnpm test
```

若云端 pnpm 默认存储不可写，给两条安装命令加上 `--store-dir /workspace/memory-lab/runs/pnpm-store`。三次运行各自在 `runs/` 中新建随机目录，各含 `before/`、`fixed/` 和 `results.json`。堆 ID 仅在本次进程内有效。原始堆只留在本地。实验目录中的结果文件是经核对保留的一次记录，复跑不会覆盖。

不带参数的 `verify` 只检查已保存的结果，也可以从仓库根目录直接执行 `node experiments/collaboration/verify.mjs`，无需安装依赖。检查新结果时，将三次运行打印的绝对目录按顺序赋给 `SHARED`、`SLOT`、`EXPORT`，再执行以下命令。前两组在采集后离线查询。第三组在实际注销前将预测写入 `predictions.json`。

```sh
QUERY="$(mktemp "$PWD/runs/cuts-XXXXXX")"
pnpm --silent --dir experiments/collaboration inspect:cuts "$SHARED" "$SLOT" > "$QUERY"
pnpm --dir experiments/collaboration verify "$SHARED" "$SLOT" "$EXPORT" "$QUERY"
```

`inspect:cuts` 只读末次复查堆和原有候选报告，按证据文件摘要配对。对每个推荐逐一模拟取消一条精确引用。输出 `result` 是排除显式弱边后的字面路径搜索，`conditional.result` 另查 WeakMap 的键和值。后者的 `disconnected` 以声明的根和已核对的条件关系为前提，`alternate-without-pairs` 表示找到了一条不经过这些标注的路径，`unknown` 表示无法裁决。具体假设和反例见实测报告。

共享文档用未改写的 npm 模块。固定 Tiptap 主体，由单个进程内的 ESM 解析钩子切换协作绑定。用包内 source map 的源码计算 Git blob ID，对照上游问题前后的插件文件。单例实验直接加载两套已发布的核心包，分别核对 Extendable 和 ExtensionManager 的源码 blob。两个实验都会再跑一次不安装探针、不调用堆分析器的操作序列，比较清理与存活结果。无探针复跑仍有测试断言和 WeakRef 观测。

## 直接用 Memory Lab 入口复查

将 `CASE` 设为上面任一轮的 `before` 或 `fixed` 目录。在仓库根目录运行以下命令。普通候选分析可因选样、路径或源码预算返回退出码 2。此时先读 `status` 和 `completeness`，不能把它当成一次完整的全堆排查。

```sh
node src/cli.mjs candidates --series "$CASE/series.json" --output "$CASE"
node src/cli.mjs candidates --series "$CASE/series.json" --ownership "$CASE/owners.json" --output "$CASE"
node src/cli.mjs analyze --run "$CASE" --final-phase followup
node experiments/collaboration/cuts.mjs --brief "$CASE"
```

省略 `--ownership` 即关闭。开启后，标准输出的 `firstEvidencePath` 指向简短 JSON，`resultPath` 指向完整报告。`ownership.findings` 列出逐条证据，`ownership.decisions` 标明共享、释放与不确定项。完整报告的 `groups` 仍按原逻辑选择。把身份对照表交给评分器的步骤在排序之后，分析器不会读取 `oracle.json`、上游补丁或修复版本结果。

若要了解只解除一条关系能否释放建议复查的对象，最后一条命令会对首组的每个实例单独查询并显示另一条路径的末段，如 [延迟导出样例](export-brief.json)。仅支持本实验采集目录，在运行带 `--ownership` 的命令后使用。它不依赖 Meta 分析结果。完整记录仍可通过上面的 `inspect:cuts` 获取。

## 归属证据的来源

- `lib0-subscriptions` 只观察指定长寿命对象上的 `on/off`，保留回调身份，按显式同步作用域记录注册、匹配释放和关闭顺序。连续两个检查点必须存在同一持有者、回调、接收者和非弱 Map → Set → 回调 → 直接捕获的 this 路径。至少两个独立关闭作用域重复出现，才列入优先结果。另一个订阅的清理栈只能提示复查位置。异步归属缺失、闭包形状不同、多个所有者或路径预算耗尽时会漏检或返回未知。
- `persistent-properties` 只观察声明的持久工厂上的对象写入。每次返回用原始堆验证精确属性边，要求不同关闭作用域曾把不同对象留在同一属性，最后一次复查仍由该属性持有。此路径可发现没有进入增长候选的替换型残留。
- 两种输入都要求同一 isolate、epoch、按顺序对应的阶段和快照 SHA-256。散列验证一致性。作用域语义、探针完整性和调用栈仍依赖采集方。采集前需明确哪些资源在业务上允许跨文档、会话或全局共享。
- 初期的 `--listener-evidence` 路径保留为独立 EventTarget 对照。它复用原观测器的四元组和既有入选路径，检查关闭后回调，和上述两种输入互斥。只有原生 EventTarget 与逻辑堆路径单测，未执行浏览器验证。详见 [原始合成计划](../listener-lifecycle/PLAN.md)。

实验中的逐条取消订阅和自然替换只发生在一次性测试进程。CLI 仅读取保存的证据并产生报告，不会改动被测应用。
