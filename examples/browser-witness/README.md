# Chromium 事件监听器的持续保留见证

本轮用本地浏览器检查同一 DOM 节点持续登记的回调是否仍持有指定对象。R3 已经选中了 OpenLayers 和 Choices 的已知目标，但两份历史采集只留下原生容器的字面路径。本轮锁定 R3 实现 `de06472`、交付 `ab7fd17` 和两份采集摘要，再用新的独立登记观测补充路径证据。

## 同字节结果

两次新采集分别有 5 个正例和 7 个负例。每次的正例 Hit@3、Hit@10 都从 0/5 升至 5/5，MRR 从 0 升至 1。每个目标都是无并列的第 1。两例是参与设计的公开真实库，两例是开发用浏览器对照，一例是预留的浏览器 API 对照。每次负例前三和前十均从 0 增至 3，新增审查量全部来自换持有者案例。两次是对同一方案的独立重复采集。逐案名次、并列区间、分母、增量、候选遗漏和实际耗时见对照表。[逐案对照](comparison.md) · [机器可读结果](comparison.json)

对原有两套 14 案逐字节复验，每套 7 个正例的 Hit@3 为 4/7、Hit@10 为 5/7、MRR 为 0.385714。两套的全部入榜 ID 和顺序都与旧版一致。其中 B03 第 5 和第 6 证据同分，按最差并列位置计 MRR 为 0.380952。未满缓存 A04 和 B05 的前十审查量仍分别为 4 与 5。两份历史 C01/C03 均保留 unknown。新采集主批的 12 案移除登记清单后，入榜 ID 和顺序全部回到旧版结果。[预注册方案](plan.json) · [新采集摘要](frozen-input.json) · [独立复采摘要](frozen-repeat.json)

## 每段证据的含义

| 段 | 本轮的证据与范围 |
|---|---|
| 声明的 DOM 节点 → 原始登记回调 | 同一 CDP 会话，在快照前后分别调用 `DOMDebugger.getEventListeners`。用 `DOM.describeNode` 的 backendNodeId 过滤到该节点，并核对事件名、捕获标记、回调堆 ID。每次读取后释放调试句柄。快照前后的登记项必须逐一相符。校准中绑定回调的 `handler` 指向另一对象，`originalHandler` 与实际登记值相同。 |
| 原生存储 | 两个库都观察到 EventTargetData、向量或 backing、RegisteredEventListener、EventListener、V8EventListener 与回调之间的 element 路径。这些原生索引和对象只帮助解释遍历。排序从独立登记的回调开始，完全绕过这段存储结构。 |
| 绑定函数 → 接收者 | 限定 V8 版本的 JSBoundFunction 以 internal `bound_this` 表达绑定接收者。只接受闭包、对应固有形状、唯一同名槽和对象目标。实测校准核对 `[[BoundThis]]` 的堆 ID，真实调用到达该接收者。 |
| 闭包 → 环境 → 接收者 | 限定 V8 导出函数的 internal `context` 和实际环境槽。要求 Context 类型形状、唯一的 context `this` 和同一目标 ID。开发对照同时验证调用命中、移除后的停止调用、目标释放。 |
| 其他引用 | weak、shortcut、任意 internal、其他环境变量、上层环境、绑定参数、对象型监听器、其他引擎版本均没有本轮的接收者见证。相应对象仍可有普通数据属性的独立见证。 |

固定 Chromium 158.0.8127.37、V8 15.8.62.31 和 Chromium revision `b8c2be851f62f6a394ec57955d7f31335d7cb6d4`。DOM 的登记与移除规则、调试接口、V8 对这些字段的写法和 ECMAScript 对绑定接收者的定义可交叉核对。[DOM 事件登记规范](https://dom.spec.whatwg.org/#concept-event-listener) · [CDP 事件监听器接口](https://chromedevtools.github.io/devtools-protocol/tot/DOMDebugger/#method-getEventListeners) · [实测版本的 V8 堆导出源码](https://github.com/v8/v8/blob/15.8.62.31/src/profiler/heap-snapshot-generator.cc) · [ECMAScript 绑定函数](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-bound-function-exotic-objects)

校准记录保留了原始回调身份、绑定接收者内部槽和移除前后的实际调用数。12 组默认输出通过逐字节 Markdown 与业务 JSON 对照。摘要、版本或登记前后不符的三次 CLI 均给出具体 unknown 原因。[校准记录](calibration.json) · [默认与拒绝用例记录](guard-results.json)

## 阶段、标签与对照

- C01/C02 在离线上下文运行 OpenLayers 10.10.0 与 10.11.0 的 MouseWheelZoom 装卸。C03/C04 在 Vue 2.7.16 中运行 Choices.js 3.0.3，对照卸载与先调用 destroy 再卸载。两个正例在本轮均为已知开发案例。C01 的示例见证经过 keydown 闭包的环境接收者，C03 经过 mouseover 绑定函数的接收者。两例从第一轮关闭至复查均复见同一登记与槽位。修复和执行 destroy 两案在末次快照已找不到指定对象，均为零入榜。[OpenLayers 已知修复](https://github.com/openlayers/openlayers/pull/17640) · [Vue 官方 Choices 案例](https://v2.vuejs.org/v2/cookbook/avoiding-memory-leaks.html)
- D01 至 D04 对比绑定与词法接收者的持续登记和及时移除。D05 的第一轮对象在复查时仍存活，同一回调从 document 移到 window，旧路径的布尔序列为 false、五次 true、false。其余尚在原处的 3 个满足连续观测门槛的接收者进入前三。D06 的正常单例从第一次关闭起一直在场，登记数为 0、1、1、1、1、1、1，入榜数为零。
- H01/H02 是方案固定前预留的按钮 pointerup 与 AbortSignal 浏览器 API 对照，两案分别持续登记或调用 abort。H01 的目标在两次复采均为无并列第 1，H02 实际释放且零入榜。两例是本地编写的浏览器用例，未引入第二批新的第三方库。
- 每案先捕获基线，在第一轮挂载过程中读取独立目标标签，在五次关闭和一次复查后核对同一对象。每份快照前有一次丢弃数据的身份分配采样，两次读取登记时没有句柄跨过被测快照。原始数据、清单和评分 oracle 各自保存在本机，排名器只读快照与通用登记清单。目标名、oracle、用例编号和预期结果均未传给算法作为筛选条件。独立评分器在 CLI 退出后读取 oracle。
- 登记按当前快照 SHA-256、采集 epoch、阶段和实测引擎绑定。每一阶段从全部登记的原始回调向前检查受支持的槽位，重复见证还要保持 owner、事件名、捕获标记、回调、环境和接收者的身份一致。原有排序仍先输出按数据槽位成立的线索。对原排序中缺少强路径的入选对象，新增登记见证沿用原来的连续关闭与最近两个区间创新高规则。一个对象的多个监听器仅产生一条排序行。
- 采集身份与登记完整性由调用者声明。快照前后相符只证明采样时点的观测，一份见证只能说明该阶段观察到的一条保留关系。容量、预期寿命和异常需要独立证据。正例选中了全部 5 个标注对象，两个真实库正例仍因预算而获得 `incomplete` 报告。每套新采集有 11 个组未查、已选组内另有 547 个对象未查。基线已有对象、未观测根的监听器、未入选家族及其他引擎均可能遗漏。
- 官方 MemLab 2.0.6 使用默认 findLeaksBySnapshotFilePaths 和同一采集的基线、挂载、复查三份快照。两次新采集里，C01/C03 目标都在代表路径中间，端点均未命中。C04 有一个聚类，指定目标已释放。官方输出没有可比较的对象排名。

## 在本机重放

在此工作树根目录执行。固定引擎为旧版 `ab7fd17` 与新版 `903b308`。固定逻辑的前一提交为 `52bd645`，两者之间只改了可选报告的证据范围文字。Node v24.13.0、Playwright Core 1.62.1、MemLab 2.0.6，依赖由本机 pnpm 缓存安装。本目录旁的 R3 工作树提供两套历史快照、既有官方聚类结果与四个已验证的公开 npm 包。

```powershell
.\examples\browser-witness\replay.ps1 -Run browser-witness-local-check
.\examples\browser-witness\replay.ps1 -Run browser-witness-fresh-check -Recapture
node --test test/listener-witness.test.mjs test/retention-ranking.test.mjs test/retention-evidence.test.mjs test/candidates.test.mjs test/candidate-input.test.mjs test/candidate-completeness.test.mjs test/heap-semantics.test.mjs test/path-semantics.test.mjs
node examples/retention-ranking/verify.mjs --compare-baseline
```

以上两条重放命令分别使用现有字节和新采集，每次请选择新输出名。单独复核 C01 的实际 CLI 与官方默认过滤可使用以下命令。测量脚本按提交归档源码，记录每案命令、退出码、毫秒数、标准输出和结果路径。

```powershell
node src/cli.mjs candidates --rank-retention --series runs/browser-witness/C01/series.json --output runs/manual-c01
node src/cli.mjs candidates --rank-retention --series runs/browser-witness/C01/heap-only.json --output runs/manual-c01-heap-only
node examples/browser-witness/measure.mjs runs/browser-witness browser ab7fd17 runs/manual-old
node examples/browser-witness/measure.mjs runs/browser-witness browser 903b308 runs/manual-new
node examples/browser-witness/measure.mjs runs/browser-witness browser memlab runs/manual-memlab
node examples/browser-witness/probe.mjs runs/manual-probe.json
```

公开库只加载到无外网访问的新上下文中。Git 只跟踪源文件、摘要、校准和评分结果。原始堆快照在本机 runs 目录中。
