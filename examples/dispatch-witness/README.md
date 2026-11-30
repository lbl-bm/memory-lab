# R6 共享分派器的回调持有路径

**保留 R4 对象排序。** 在公开 jQuery 3.7.1 的普通直接事件登记中，R6 找回了开发目标和 3 个留出正目标。两次独立采集中，正常未满缓存都增加了 3 条前三、4 条前十审查项，超过预注册门槛。R6 适配器留在本地实验分支，需显式指定 `--rank-retention --dispatch-witness`。R5 分组仅作为既有实验保留。[逐案实测](comparison.md) · [机器可读结果](results.json)

## 对象排名和审查量

下表为每次采集的结果。主批和复采分别评分，分母不叠加。每个独立正标签占 1，未命中计 0。负例审查量是负例前 K 个对象行数的总和。所有 88 个案例×采集组合的异常判定均为 `unknown`。

| 数据集 | 正目标 | Hit@3，R4 → R6 | Hit@10，R4 → R6 | 对象 MRR，R4 → R6 | 负例数 | 负例前三 / 前十，R4 → R6 |
|---|---:|---:|---:|---:|---:|---|
| R3 历史 | 7 | 4 → 4 | 5 → 5 | 0.386 → 0.386 | 7 | 6 / 9 → 6 / 9 |
| R4 浏览器 | 5 | 5 → 5 | 5 → 5 | 1.000 → 1.000 | 7 | 3 / 3 → 3 / 3 |
| R5 冻结集，含 R6 开发例 J01 | 5 | 4 → 5 | 4 → 5 | 0.600 → 0.800 | 6 | 9 / 11 → 9 / 11 |
| R6 新留出集 | 4 | 0 → 3 | 0 → 3 | 0.000 → 0.625 | 6 | 0 / 0 → 3 / 4 |

两版在每份新留出集均选中 4/4 正目标。末次关闭及复查阶段，有受支持持有路径的正目标均由 0/4 增至 3/4。H01 两个接收对象显示名次 2、1，两者证据同分，区间均为 1–2。H02 的存续对象独占第 1。X01 的存续对象已入选，缺少支持其 `Map` 分派器的路径。按每个对象在同分区间的最末名次计，新留出集 MRR 为 0.500，Hit@3 与 Hit@10 仍为 3/4。按每个正例的首个正确目标计，两个指标均为 2/3，案例 MRR 为 0.667。

已知开发案例 J01 的首个接收对象由未入榜升至第 1，释放对照 J02 有 0 条入榜。H06 采用容量 12 的正常缓存，五次关闭只填到 5。J01 和 H06 的首个对象均有五次连续关闭见证，最近增长量均为 2，应用回调数量均为 `0,1,2,3,4,5,5`。两次实跑都各有 5 个对象的分派路径、4 个对象入榜。H04 正常常驻的两条回调在末次关闭与复查均可见，增长序列为 `0,2,2,2,2,2,2`，0 条入榜。H05 的容量 4 周转样例在第三次关闭之前已满，序列为 `0,2,4,4,4,4,4`，也有 0 条入榜。当前观测无法把 H06 的正常填充与 J01 的累积区分开来。

两次留出采集各有 175 个抽查对象，组内因预算省略 69 个，正例有 4 个对象标签，含混合案例的 2 个负标签均未入榜。未入榜且状态为未知的候选从 169/175 变为 154/175。两版各有 22/88 份 CLI 报告标记为 `incomplete` 并返回退出码 2。这 22 份均触及候选抽样上限，仍产生可评分的对象报告。总体覆盖局限于末次关闭时相对基线新增、被候选筛选选中的对象。预算最多 16 组、每组 8 个、总共 64 个对象，按案例分别计算。省略组的对象总数未枚举。逐案文件含目标是否入选、是否仍存活、同分区间、覆盖、各预算及耗时。[逐案对照](comparison.md)

## 三份独立证据

开发校准在空白本地页面中加载校验过完整字节的官方 jQuery 3.7.1，给同一 DOM 所有者登记两个可独立移除的回调。应用执行真实 DOM 事件并记录两项各自增加的调用次数。CDP 另查原生登记，校准程序用 jQuery 的私有查询接口提取交叉核验身份，再从该阶段的原始堆字节独立读取存储边。校准保留了两项接收对象，以便直接观察登记解除后仍存活的对象。排名器只读序列和堆，独立标签、响应计数与私有查询结果仅用于校准或评分。[校准程序](calibrate.mjs) · [实测路径与哈希](calibration.json) · [jQuery 3.7.1 事件源码](https://github.com/jquery/jquery/blob/3.7.1/src/event.js) · [官方 .off() 说明](https://api.jquery.com/off/)

| 校准阶段 | CDP 原生登记 | 应用回调记录 | 一次 DOM 事件的两项响应 |
|---|---:|---:|---|
| 两项都登记 | 1 | 2 | 1，1 |
| 仅解除第一项 | 1，同一分派函数 | 1，第二项的原记录 | 0，1 |
| 再解除第二项 | 0 | 0 | 0，0 |

独立留出 H02 在按钮的 `pointerup` 上使用命名空间选择性解除。被解除的接收对象由另一个持有者保留，两项对象均仍存活。第一次关闭以来的左项在末次关闭有路径，复查阶段原记录消失。右项的记录 ID、应用回调 ID 和原生分派 ID 延续，数组位置从 1 移到 0，响应由 `[1,1]` 变为 `[0,1]`。X01 的独立实现也得到相同响应，当前适配器对两项均没有分派路径。X03 用弱引用保存应用回调，接收对象由其他引用保留，两个阶段均有 0 条分派路径。[阶段及身份对照](guard-results.json)

## 适配范围

启用实验开关后，每一阶段验证收集器声明的同一隔离区、采集 epoch、浏览器版本、V8 版本、原生登记的前后清单和快照 SHA-256。分派适配器从 CDP 观测到的原始函数出发，验证官方 minified jQuery 3.7.1 完整脚本指纹、事件入口和三个分派方法在同一脚本内的位置。它随后核对闭包所指的所有者与该 jQuery 实例的私有缓存键，以及缓存的 `handle` 身份是否等于该阶段的原生分派函数。内部代码元数据只用于识别当前适配版本。适配接口按单阶段实现，可另配其他经过干预验证的实现。[适配器](../../src/jquery-dispatch.mjs) · [登记及接收对象读取](../../src/listener-witness.mjs)

应用见证沿实际对象属性和数组成员读取 `owner → private store → events → event array → handler record → application callback`，再验证绑定接收对象或词法 `this` 的专门插槽。持续性跟踪私有存储、数组、记录、原生与应用函数及接收关系，允许移除前项后的数组下标移动。证据只对应已观察阶段的一条路径。候选首次与后续阶段逐一核对。泄漏归因、容量和预期释放规则都需要独立证据。

已测配置为 Windows、Node v24.13.0、Playwright Core 1.62.1、Chromium 158.0.8127.37、V8 15.8.62.31。适配限此浏览器和官方 minified 构建中的普通直接事件。委托 selector、特殊事件、重新打包的源码、其他分派实现及其他接收形式均超出已验证范围。每个登记表最多读取 256 项，每个采样点全局最多 2048 项。表中任一记录形态无法验证时，该登记在此阶段得不到见证，超出全局预算会撤回该阶段的适配结果。两份留出集均无全局预算截断。采集身份为调用者声明。所有页面均为本地已知工作负载，库内跨样例复现仅支持上述范围。

## 复现

独立分支为 `feature/verified-dispatch-witness`。R4 排序基线为 `bf4010c`，R5 数据和实验起点为 `aaefc83`，预注册提交为 `a1b8a33`，打开留出评分前已冻结实验引擎 `3b4de52`。评分器用 Git 从两个精确提交导出 CLI。每个进程只接收序列、参数和输出目录。全部 8 批输入共 704 张快照，评分器在成对 CLI 前后验证冻结的快照、标签和随附文件，总计 994 份。旧输入在各自工作树原位只读。R6 两份留出集的原始字节保存在本机忽略目录。使用新的输出目录即可重跑。[预注册方案及历史摘要](plan.json) · [主批摘要](frozen-primary.json) · [复采摘要](frozen-repeat.json)

```powershell
node examples/dispatch-witness/evaluate.mjs runs/check-frozen frozen
node examples/dispatch-witness/evaluate.mjs runs/check-held holdout
node examples/dispatch-witness/clusters.mjs runs/check-clusters-review review
node examples/dispatch-witness/clusters.mjs runs/check-clusters-held dispatch
node examples/dispatch-witness/guards.mjs runs/check-guards runs/check-held
node examples/browser-witness/guards.mjs ../memory-lab-browser-retention-witness/runs/browser-witness runs/check-held/old runs/check-held/experiment runs/check-browser-guards
node examples/dispatch-witness/summary.mjs runs/check-frozen runs/check-held runs/check-clusters-review runs/check-clusters-held runs/check-guards runs/check-browser-guards runs/check-summary
```

单例 CLI 和回归测试可直接运行。普通 `candidates` 在 17 对案例上核对，另有 5 对校验普通 R4 排序开关。Markdown 逐字节相同，JSON 在移除运行时资源字段后深度相等。35 项相关回归测试通过。另有 5 项阶段或身份对照、9 项堆边或版本对照和 6 个分派行为对照通过。失效阶段、错误引擎、变化的前后清单、弱或 shortcut 边、普通内部边、改名属性、不同原生回调、相同版本名但脚本不同等均有拒绝对照。[保护性对照](guard-results.json)

```powershell
node src/cli.mjs candidates --rank-retention --dispatch-witness --series runs/dispatch-primary/H02/series.json --output runs/check-H02
node --test test/listener-witness.test.mjs test/retention-ranking.test.mjs test/retention-evidence.test.mjs test/candidates.test.mjs test/candidate-input.test.mjs test/candidate-completeness.test.mjs test/heap-semantics.test.mjs test/path-semantics.test.mjs examples/registration-review/review.test.mjs
```

官方 MemLab 2.0.6 默认过滤使用同一批快照中的 baseline、target、followup 三点，保留官方筛选与聚类。对 R5 与 R6 的 36 个案例×采集组合逐个重新运行。每例成功产出空聚类，目标均未进入输出。其余 52 例引用相同冻结摘要、同版默认过滤已有实跑结果。端点命中和目标在代表路径上的覆盖单报，MemLab 没有对象名次。下例在 PowerShell 中直接运行和评分器相同的官方调用。[逐批聚类结果](comparison.md)

```powershell
New-Item -ItemType Directory runs/check-memlab-H02
node --expose-gc --max-old-space-size=2048 src/memlab-worker.mjs runs/dispatch-primary/H02/baseline-0.heapsnapshot runs/dispatch-primary/H02/target-1.heapsnapshot runs/dispatch-primary/H02/followup-5.heapsnapshot runs/check-memlab-H02
```

重采需要同一台机器的本地浏览器和已校验的 jQuery 缓存文件，默认读取相邻 R5 工作树。采集浏览器禁止页面联网。新采集会取得新的对象 ID 与快照摘要，`recapture` 模式核验新清单及其每份文件。原始冻结输入的验收使用默认 `locked` 模式。

```powershell
node examples/dispatch-witness/calibrate.mjs runs/check-calibration
node examples/dispatch-witness/capture.mjs runs/check-captures/dispatch-primary
node examples/dispatch-witness/capture.mjs runs/check-captures/dispatch-repeat
node examples/dispatch-witness/evaluate.mjs runs/check-recapture holdout runs/check-captures recapture
```

两次全量 CLI 重放可用 `verify-replay.mjs` 比较排入的完整对象顺序摘要、逐目标状态、同分区间、候选范围、负例审查数和两个 Memory Lab CLI 的退出状态。实测的两轮命令与验证记录如下。[同字节重放记录](replay-check.json)

```powershell
node examples/dispatch-witness/evaluate.mjs runs/r6-frozen frozen
node examples/dispatch-witness/evaluate.mjs runs/r6-holdout holdout
node examples/dispatch-witness/evaluate.mjs runs/r6-frozen-replay frozen
node examples/dispatch-witness/evaluate.mjs runs/r6-holdout-replay holdout
node examples/dispatch-witness/verify-replay.mjs runs/r6-frozen runs/r6-holdout runs/r6-frozen-replay runs/r6-holdout-replay runs/check-replay.json
```
