# 回调身份与持有关系回归

Handsontable（H01）和 Code - OSS（VS02）均为[已知回归](cases.json)。两题各 3 次旧版 Chrome 会话都在第一名给出已核实的责任引用。修复版均未指认合法同伴。H01 [原留出成绩](../probe-evidence/h01.json)仍为 0/3。本轮结果不能计入迁移成绩。

[新留出题 H02](transfer/README.md) 在 CodeMirror 5 上复现，修复版释放，定位 0/3。未达到 2/3 的迁移门槛。没有与 Meta MemLab 比较。

## 在 Windows 复跑

在仓库根目录使用 PowerShell。保留本机的 `runs` 输入缓存。以下入口先使用 `db0d2f2`，再使用[冻结探针](freeze.json) `454142f`。它创建新目录并打印 `comparison.json` 的位置。

```powershell
.\experiments\callback-identity\verify.ps1 -Run
```

去掉 `-Run` 可在原机复核[这次的两组回执](regressions.json)、独立留出题回执及测试日志。这个复核入口退出码为 0 表示记录一致，H02 的成绩仍是未命中。只跑单题可用 `.\experiments\callback-identity\run.ps1 -CaseId H01` 或 `-CaseId VS02`，单题采集不代替两题配对核验。历史回执另用 `.\experiments\probe-evidence\verify.ps1`，它从旧提交加载当初的评分器。

- [运行环境](runtime.json)固定于 Windows、Node 24.13.0、pnpm 10.15.0、Chrome 159.0.8154.59。已安装的 Chrome 从历史测量的 158 更新到 159，两组都用 159 实测。全程 Standard，MemSafe 关闭。独立临时浏览器配置、启用沙箱、回环服务。预检失败就停止，不切换全局版本。
- 干净检出需先运行 `pnpm.cmd install --frozen-lockfile --ignore-scripts`。准备 [VS02 缓存](../decision/vscode-addon/README.md) 时只需 `runs/code-pairs`、对应两版源码与锁定依赖、独立 Node 22.21.1 和 npm 10.9.4。准备 [H01 材料](../probe-evidence/README.md) 时用已锁定的两个 Git 树，各核对 2200 个文件。可以用 `-Cache` 指定含 `tree.git`、`sealed-old` 和 `sealed-fixed` 的目录。入口不下载应用源码，不自动启动 CI。
- 每个探针版本、每道题、每个应用版本分别先关探针 3 次，再开探针 3 次。每次 1 轮暖机、3 轮正式操作。每轮等 250 毫秒再 GC，重复两次。末尾再等 1000 毫秒，同样采样。UI 超时 10 秒，会话上限 120 秒。每次独立启动 Chrome。详见[协议](protocol.md)。

## 如何核对引用

1. 对支持的同步登记调用记录原回调的弱引用。若同一次登记把它写进接收者的 Set 或 Map，核对写入时的接收者和函数身份，另计一个写入槽。写入有歧义、被淘汰或容器被替换时弃判。
2. 登记观察对象后与关闭后分别读回原字段和成员。公共路径只读数据属性，声明的私有集合通过未绑定的私有方法读回。检查 Set 成员，或 Map 中同一键对应的函数。
3. 对直接使用词法 `this` 的同步箭头回调，构建时在原函数体第一条业务语句前加入受控返回分支。核验时只调用读回的同一函数，检查实际返回的 `this`。不包装业务回调。异步、默认值、解构等不安全参数不走该路径。若接收者还有已登记的同代对象，最多额外核对一条直接数据字段及两种身份编号。对象生命期由业务动作和独立弱引用提供。
4. 将实际执行的写入编号与构建包、原文件哈希和重新解析得到的行列号核对。算法只按经过核验的引用分组和排序。评分器在预测生成后才比对题目答案。任一必要证据缺失或错配时，该条引用不计分。核验得到的是一条真实的持有关系，不能据此断定唯一 GC 根。

H01 旧版第二轮示例见 `before/on-1.json` 的 `measurement.journal.rows`。在 [manager.js 第 142 行](https://github.com/handsontable/handsontable/blob/86f60d244f735b218cfaeb4345ea7512edac8db3/handsontable/src/themes/engine/manager.js#L142) 登记的回调 `w68` 经 [builder.js 第 190 行](https://github.com/handsontable/handsontable/blob/86f60d244f735b218cfaeb4345ea7512edac8db3/handsontable/src/themes/engine/builder.js#L190) 进入集合 `w12`。关闭后集合仍含这个函数，函数的接收者 `w67` 已进入销毁流程，其 `hot` 仍指向已关闭表格 `w57`。每个会话的编号仅在该会话内可比。修复版对应回调和表格均被回收，常驻表格可输入、还原和继续使用。

VS02 旧版在 [editorGutter.ts 第 119 行](https://github.com/microsoft/vscode/blob/2294cd06ff23310d8ac282c40654a0f0f7e700d4/src/vs/editor/browser/widget/diffEditor/utils/editorGutter.ts#L119) 写入视图。第 64 行进入清理时成员还在。收尾时该 Map 已回收，仍持有目标的是工具栏的 `_onDidChangeMenuItems._listeners.value`，登记位置为 [gutterFeature.ts 第 276 行](https://github.com/microsoft/vscode/blob/2294cd06ff23310d8ac282c40654a0f0f7e700d4/src/vs/editor/browser/widget/diffEditor/features/gutterFeature.ts#L276)。旧版暖机后另有 3 个正式实例存活。修复版全部释放并正常复用 ID 1。两边都核对分屏文本、全关后等价状态和重新打开。

## 2026-12-16 实测

正式配对共 48 个会话。基线回执在 `runs/callback-87021a53faa04ae5885bb76051e42b76/run.json`，新版在 `runs/callback-ffbeab20864642c3b127033241d67295/run.json`。每份索引的 `vs02` 指向对应工作台回执。H01 回执在同目录的 `before` 和 `fixed` 下。完整本机回执不入 Git。

开发期还保留了 `runs/callback-1724c762bc744257a78891d7cdb123e6` 和 `runs/callback-d29f53c9808446ffa32223b728d2435a`。当时的 `9abfc82` 只核验到了接收者，随后补上同代直接字段的二次核对。表格仅使用统一归档入口下的整组结果，没有从开发期挑选会话。每格是 3 次全会话耗时的中位数，单位为毫秒。末列比较同一新版探针的开关差值。

| 题目与应用 | 基线关 | 基线开 | 新版关 | 新版开 | 新版开减关 |
| --- | ---: | ---: | ---: | ---: | ---: |
| H01 旧版 | 5642 | 5571 | 5487 | 5490 | +3 |
| H01 修复版 | 5548 | 5480 | 5459 | 5440 | −19 |
| VS02 旧版 | 7034 | 7422 | 7135 | 7134 | −1 |
| VS02 修复版 | 6894 | 7355 | 6998 | 7220 | +222 |

VS02 修复版开启时有一次耗时 9295 毫秒，已保留。小样本有波动，负差值不说明提速。新版 VS02 旧版和修复版的插桩构建各比普通构建多 3590 和 3717 毫秒。新版 H01 每侧一次性构建等会话外工作共 1567 和 1340 毫秒，无法分别估算开关各自的准备成本。

基线 H01 各轮订阅收到 1 条、保留 1 条、未核实 1 条。新版各轮未核实降为 0。H01 和 VS02 最高用量分别为 338/1326/1369 与 456/1382/1884，对应资源、事件、身份数上界。总预算仍为 512/2048/4096。没有加额诊断或堆快照。原生事件仍有丢弃，详见每会话的 `coverage` 和 `counts`。不能外推到未捕获的关系。

[复核器](review.mjs)从原始回执重算排名、来源、开关一致性和预算。对每轮真实结果的副本做 90 次 H01、54 次 VS02 缺失或错配检查，全部对被破坏的身份弃判。[测试记录](checks.json)来自独立 Git 导出。30 项相关测试通过。全量 284/286 通过。基线同样有两项文件符号链接测试受 Windows EPERM 阻塞，未改权限或跳过测试。
