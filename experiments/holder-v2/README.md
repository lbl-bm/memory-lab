# 从源码假设核对实际持有关系

**Code - OSS 首次出现了源码组难以稳定定位的题。** 三个独立会话只有一个找到正确引用。工作台关闭时仍有控制台错误，整题保留诊断状态。AG Grid 的三个会话均定位正确，它适合作为多个持有者并存的回归题。

本批在 2026-12-21 的 Windows 工作区执行。基线 `cba69c4`，准入协议 `6546ad4`。Memory Lab 使用 Node 24.13.0、pnpm 10.15.0、Standard 和沙箱 Chrome 159.0.8154.112。全程使用本地合成业务数据、临时浏览器和回环服务。没有付费 API、MemSafe、原始堆或新增自动识别规则。

## 选题与成绩

[准入清单](intake.json) 单列企微智能表格 WX1、飞书多维表格 FS1。工作区没有发现可隔离运行的版本对、源码和本地数据夹具。先登记关联记录、视图切换、异步结果交付和同伴检查，未登录、未接触线上业务。不能据此认定产品存在缺陷。AG Grid 仅代表自己的开源表格引擎。

两位独立出题人均选用了各自预先记录的第一对上游版本。每题 3 个新定位会话，仅开放旧源码、现象和中立 UI 动作。统一上限为 420 秒、22 次取材、96 KiB 材料与一次 12 KiB 提交。未开放修复提交、判卷目标或动态结果。匿名交卷后，出题人按已封存的对象、持有者、强边与旧源码位置评分。[流程](protocol.md) 使用独立上下文和有限取材命令隔离，同机没有操作系统级目录隔离。

| 场景 | 旧版源码前三命中 | 三次各自的旧 → 修残留数 | 核验用时中位数 | 结论 |
| --- | ---: | --- | ---: | --- |
| V1 · Code - OSS 网页工作台 | 1/3，另外两次未命中 | 3 → 0，3 → 0，3 → 0 | 4 ms | 仅诊断，严格验收未过 |
| G1 · AG Grid 库存工作台 | 3/3，均为首选命中 | 3 → 0，3 → 0，3 → 0 | 27 ms | 正式动作通过，未区分源码组 |
| G1-cache · 原始列切换方式 | 不计分 | 3 → 1，3 → 1，3 → 1 | 15 ms | 仍留最后一代，未通过全释放 |
| T0 · Tabulator 已知题 | 不计分 | 3 → 0，3 → 0，3 → 0 | 2 ms | 已知校准 |

六份源码回答均在预算内，未误责活跃同伴。每个场景先跑三对普通基线，再跑三对开启核验的会话。每个会话有一轮暖机和三次正式关闭，250 ms 后做两次 GC，收尾等待 1000 ms 后再采样。48 份回执使用不同的临时配置和渲染隔离环境，开关核验未改变本批存活代数，同伴和重开检查均通过。表中用时为每场景六次核验本身耗时的中位数，包括 CDP 通信。整场会话配对耗时差中位数依次为 −83.5、+26、−22.5 和 −78.5 ms，受启动和调度影响，不据此声称加速。

定位者先提出假设，评测端在交卷后结合判卷材料指定观察对象、对照路径和候选源码。运行结果只验证给定对象和路径。没有让 Agent 看到验证结果后再次答题，不能推断工具提高了命中率。公布后这些题只作回归使用。

### V1 工作台

Code - OSS [9ccad27](https://github.com/microsoft/vscode/tree/9ccad27a28926fc5dedebf2cba812fdbdbff53d4) → [c41c978](https://github.com/microsoft/vscode/commit/c41c97899eaafc31571a0835f4be618bdfcc699e)。每版按各自 .nvmrc 使用 Node 24.18.0 和 npm 11.16.0。根目录、build 和 remote/web 的锁分别核对并执行离线 npm ci 预检，构建器核实每版 4316 个输入。没有构建 Electron。

保留 notes.txt。实际双击打开 draft.txt，跳到开头与结尾，关闭标签，编辑并撤销同伴，最后重开。评分对象是每次关闭后已销毁的 EditorInput。两个未命中的会话主要检查文本模型、工作副本、编辑器组和异步释放。未核验的其他对象仍然未知。

- 旧版 9 个旧实例全都出现在 `HistoryService.editorHistoryListeners._store` 的 Map 键中。该表也持有活跃同伴。修复版只剩同伴命中。
- 在检查的时点，最近历史条目、按编辑器划分的导航表、编辑器组索引都没直接持有这 9 个对象。编辑器组索引命中了同伴。恢复历史所用的资源描述与旧输入即使同路径也不是同一对象。
- [旧源码第 908 行](https://github.com/microsoft/vscode/blob/9ccad27a28926fc5dedebf2cba812fdbdbff53d4/src/vs/workbench/services/history/browser/historyService.ts#L908) 将监听器表交给释放辅助函数。[第 2189 行](https://github.com/microsoft/vscode/blob/9ccad27a28926fc5dedebf2cba812fdbdbff53d4/src/vs/workbench/services/history/browser/historyService.ts#L2189) 写入 Map。这是源码核对，动态检查直接证明的是键身份。
- **严格失败保留。** 12 份回执各有 1 条包含 `join.stopExtensionHosts` 的控制台错误，全部未通过既有 `verifySession`。独立的 [shutdown.mjs](fixtures/V1/private/shutdown.mjs) 在关闭浏览器上下文期间复现同一提示。动作结束时原有检查通过。每次没有阻断请求、缺失资源或页面异常。首批第 6 次在导航阶段超过 10 秒，尚未执行操作。整批保留，未并入后续完整复跑。等待与超时预算未变。

### G1 表格与缓存

AG Grid Community [a471845](https://github.com/ag-grid/ag-grid/tree/a4718452424f9d7e2c537c011dc604d543e00217) → [fedada3](https://github.com/ag-grid/ag-grid/commit/fedada3b57191524bd6a921b01f34dabf7deddf4)。真实表格引擎，精简本地库存页面，160 条合成记录。切换补货计划、展开列组、按在途数量排序、搜索、清空查询、返回并检查物料同伴。

- 工厂的 `destroyFunctions` 通过绑定参数 0 持有 9/9 个退役组。三个复用列 stock、inbound、total 的同步可见性监听器分别通过绑定的 this 命中相同的 9/9 个组。两类持有关系可以同时成立。工厂还持有正常物料组，不能凭命中就要求清空整个容器。
- [建组语句](https://github.com/ag-grid/ag-grid/blob/a4718452424f9d7e2c537c011dc604d543e00217/community-modules/core/src/ts/columns/columnFactory.ts#L247) 和 [注册监听语句](https://github.com/ag-grid/ag-grid/blob/a4718452424f9d7e2c537c011dc604d543e00217/community-modules/core/src/ts/entities/providedColumnGroup.ts#L158) 是源码上相应的检查点。核验器没有调用回调，也没有插桩记录语句执行。
- 出题人首版流程中概览不复用全部叶列。修复版仍保留最后一代。出题人在开放题目前调整了概览列配置并清除排序，保证三列持续复用。首版流程单列 G1-cache。复演原始脚本时核对了原始版本的运行脚本摘要。修复版三次都只在 `lastPrimaryOrder → 列 → originalParent` 找到最后一代，未在工厂队列、已查 stock 列监听器或当前列树命中。证据支持检查上一轮缓存，不足以断定它应该清空或会无限增长。

### T0 已知对照

在上批 Tabulator 题上，两个常驻列分别经 cells 和 Cell.row 持有同一批旧子行，当前行集合和显示行集合均未命中。常用库存同伴只在其自己的列命中。初次直接读继承字段得到 missing-field，保留弃判。随后显式声明原型层级并按完整协议复跑。详见 [批次索引](batches.json)。

## 调用核验器

在本机仓库根目录执行。入口沿用 Memory Lab runner。既有工具箱和旧版成绩均未改动。

```powershell
.\windows\preflight.ps1 -Manifest .\experiments\holder-v2\intake.json
node.exe experiments/holder-v2/check.mjs --before runs/holder-v2/G1/private/old.json --fixed runs/holder-v2/G1/private/fixed.json --plan experiments/holder-v2/grid.json
node.exe experiments/holder-v2/cache.mjs
node.exe experiments/holder-v2/workbench.mjs experiments/holder-v2/vscode.json
```

工作台入口如有严格失败，会保存全部可用回执并以非零退出。可用 `node.exe experiments/holder-v2/export.mjs "runs/review-$([guid]::NewGuid()).json"` 重算本机留存的四个批次。导出只读本地历史，输出必须不存在。[脱敏结果](results.json) 含版本、运行脚本摘要、逐代命中、源码候选、取材预算和匿名判卷。每条 status 按三代退役对象、活跃同伴排列。预检和原始回答留本机，不提交浏览器原始数据。

新机器先准备锁定依赖和 [Code - OSS 工具链](../decision/vscode-addon/README.md)。公开 CI 不自动获取上游。仅在不存在对应目录时把 fixtures/G1、fixtures/V1 分别复制到 runs/holder-v2/G1、runs/holder-v2/V1。在仓库根目录显式运行 `node.exe runs/holder-v2/G1/private/prepare.mjs`。V1 依次运行 `.\runs\holder-v2\V1\private\get-font.ps1` 和 `node.exe runs/holder-v2/V1/private/prepare.mjs`。构建仅针对锁定版本，缺少本地 Node、esbuild 或锁文件时停止。不得用全局环境代替。旧题 T0 另需 [上一批](../agent-blind/README.md) 的 Q3 本地夹具。新检出可复跑产品对照，不能重建原始盲答。

### 任意 coding agent 的输入

按 [grid.json](grid.json) 的格式给出 2 至 8 条有序路径，每条最多 16 步。项目按 [toolbox 约定](../../toolbox/README.md) 提供 subject 与 peer。普通字段只读自身数据描述符。锚点可用 window、element:元素ID 或本地可信场景 anchors() 暴露的上层存活服务。不要在宿主里给待判对象额外添加强引用。仅对授权的本地普通数据对象使用，代理对象的反射操作可能触发应用代码。

- `@base` 取一层原型。`@items` 枚举数组。`@props` 枚举普通对象自身可枚举字符串字段。`@keys`、`@values` 和 `@get:字符串键` 检查 Map。`@set` 检查 Set。
- `@boundThis`、`@boundArg:0` 等只能作为末步。最后一次 GC 和正常弱引用读取结束后，临时获取 CDP 的绑定槽并在同一渲染环境按对象身份核验。最多检查 160 个函数条目。重开前释放整个临时句柄组。
- `identity-match` 证明声明的路径确实通往这个对象。`not-in-path` 只排除该路径与检查时点。`collected` 表示目标已回收。访问器、缺字段、读不到的内部槽、循环或超限会留下未判原因。普通路径每条最多 4096 次访问，共享 10000 次及 100 ms 遍历限额。不会把源码行摘要当成实际写入证据。
- 如果对象不是同一类型，不能用其中一个对象的未命中来排除另一个对象的泄漏。例如检查 EditorInput 无法替代对 TextFileEditorModel 另做身份核验。

直接相关测试 39/39。全部 test 目录测试 331/333，test/handoff.test.mjs 两项在 Windows 创建文件符号链接时收到 EPERM。保留失败，未改系统设置。
