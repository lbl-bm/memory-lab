# R19 scoped delivery attribution

从本项目根目录运行以下 PowerShell 命令。固定 Chromium 为 `Chrome/158.0.8127.37`，Node 为 `v24.13.0`。现有 `node_modules`、浏览器和归档引擎都在本机。原始采集位于本隔离树的 `runs` 目录联接，实际保存位置为 `%LOCALAPPDATA%\MemoryLab\isolated-r19-d90e77f`。

## 查看或复核已交付结果

```powershell
node examples/active-drain/verify.mjs
node --test test/active-release.test.mjs test/local-release.test.mjs test/observation-capability.test.mjs
```

核验器重新读取 612 个原始输入文件，检查 144 个冷 CLI 输出、归档引擎源码、本次指标及权威工件的 SHA-256。逐案分母、并列名次、未决原因、跨进程时点摘要、原审查入口和消耗都在机器报表中。[一页决策](decision.md) · [逐案表](case-results.md) · [结果](results.json) · [输入摘要](inputs.json) · [核验收据](verification.json)

## 从真实入口核对一案

```powershell
$caseDir = 'runs/a/download-omission'
$r19 = node src/cli.mjs candidates --series "$caseDir/usual/series.json" --output runs/manual-r19 --rank-retention --active-release "$caseDir/pair.json" | ConvertFrom-Json
node examples/active-drain/inspect.mjs $r19.resultPath
```

先看 `deliveredAndSiblingPreserved`，再看 `localPathAudit`、`status` 和 `reason`。这组样例能在外部核对实物交付，同一接收者的四个普通臂强路径也可复查；候选阶段给出 `outside-r4-selection`，最终仍为 `unknown`。将目录替换为 `runs/a/indexeddb-wrongBytes` 可见实际内容错误。查看 `runs/b/download-otherOwner` 可核对仍存活的另一个合法接收路径。`humanReviewRows` 保留所有路径、接收者和无效配对记录。

同一输入的归档基线和保留 R15 安全检查的规则消融：

```powershell
$engines = '../memory-lab-action-attribution/configs/r14-engines'
node "$engines/r4/src/cli.mjs" candidates --series "$caseDir/usual/series.json" --output runs/manual-r4 --rank-retention
node "$engines/r14/src/cli.mjs" candidates --series "$caseDir/usual/series.json" --output runs/manual-r14 --rank-retention --local-reference "$caseDir/pair.json"
node src/cli.mjs candidates --series "$caseDir/usual/series.json" --output runs/manual-guarded --rank-retention --local-reference "$caseDir/pair.json"
```

每次调用都会创建独立输出目录。退出码 2 指完整性受固定筛选或遍历限制，CLI 仍会输出候选、未决原因、路径和测量结果。计算成功与候选进入名单分开记录。R4 缺少独立动作归因输出，相应单元记为不可比。

## 原字节重放和独立复采

下列命令覆盖两种目的地、每种九个场景。用新的输出目录保存不同的重放；默认复核使用已交付的原始目录和原结果。

```powershell
node examples/active-drain/evaluate.mjs runs runs/replayed-scores examples/active-drain/inputs.json
node examples/active-drain/history.mjs runs/replayed-history
node examples/active-drain/guards.mjs runs/a/download-omission runs/replayed-guards
node examples/active-drain/presentation.mjs runs/replayed-presentation
node examples/aba-ownership/suite.mjs runs/replayed-suite
node examples/active-drain/report.mjs runs runs/replayed-report
```

报告汇总器读取首个参数目录下的 `scored`、`history`、`guards`、`presentation`、`suite` 目录；上面最后一条复现已交付的报告。重新采集会产生新会话、对象 ID、摘要和墙钟时间。以下附加命令直接在新字节上重跑四种 CLI，旧集始终可独立验证。

```powershell
node examples/active-drain/capture.mjs runs/new-collection/a a
node examples/active-drain/capture.mjs runs/new-collection/b b
node examples/active-drain/freeze.mjs runs/new-collection runs/new-collection/inputs.json
node examples/active-drain/evaluate.mjs runs/new-collection runs/new-collection/scored runs/new-collection/inputs.json
```

## 判分和成本边界

- 两个本地已审阅的浏览器工作流分别把已知内容交给实际下载流和 IndexedDB。两臂共享构建、路由、输入、共同操作、作用域与五次兄弟挑战，每臂使用全新 Chromium 进程。外部判分器才读取对象 ID、场景预期和窗口后的真实消费证据。
- 预注册分别保留物理路径变化、目的地与兄弟核对合格的变化、独立异常对象三种目标。真实正常导出计为合格的动作效应，仍属于异常负例。原始 R14 路径标记属于无排序的局部登记证据。R19 只接受既有候选内的唯一普通强归属。未入选、同站点身份歧义、其他 owner、缺少或过期的描述符均有显式记录。已选对象和展开审查以原分母计数。
- 两批采集部分同时运行。四种引擎交错顺序，各次评估使用独立冷 Node 进程；操作系统页面缓存未清空。普通臂每案的 2 次 ID 分配预热和 6 次持久快照均计成本，流式 SHA-256 随写入完成。参考臂没有堆快照、对象追踪或堆重读。判分器另解码 5 个普通堆，不参与排序。按臂记录普通堆流量、局部 CDP 调用、目的地读取、文件、独立页面复查和 RSS。浏览器 RSS 为单进程历史高水位及同一时点的进程树样本。
- 采集方需提供已有的公开单作用域动作、终点地址、挑战输入和合法兄弟，还要能审阅所有登记来源。应用并未向分析器提供接收者 ID。现有安全能力只覆盖审阅过的封闭文档和固定引擎。IndexedDB 通过本次实测键的当前值验证交付，同键覆写次数仍未知。局部登记缺席不能证明整堆释放。Playwright 封装层未逐包计量，实际总耗时已计。人工接入或审核时间未采集。
- 最终显示提交只把经过目的地核验的结论置于完整原始登记审查之前。两次真实 CLI 再运行的 JSON 判定及对象排名保持一致，路径记录全部保留。全套测试的两个历史失败和独立高入度修复分别在决策页、结果和收据列明。

下载交付按浏览器完成的文件流读取，IndexedDB 判定使用事务完成和独立只读事务。[Playwright Downloads](https://playwright.dev/docs/downloads) · [Indexed Database API](https://w3c.github.io/IndexedDB/#dom-idbtransaction-oncomplete)
