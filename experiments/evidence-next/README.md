# 冻结工具后的复判与 xterm.js 对照

**新题中，Memory Lab 组 3 次都查实了关闭后留下的回调，并交出了能释放回调的库内补丁。** 纯源码组也有 3 次将正确原因列为首选，其中 1 次又误责合法历史，且只改宿主页。因此这道题体现了核对实际引用和区分清理责任的价值。此前三题各组都已拿满定位分，尚不能认定增益能跨应用稳定复现。

2026-12-26 在 Windows 运行。工具冻结在 `225a659`，没有改变探针规则。新批次使用 Chrome 159.0.8154.113、Node 24.13.0、pnpm 10.15.0、Meta MemLab 2.0.6。原批次 Chrome 小版本不同，分开报告。全程采用 Standard，关闭 MemSafe，未调用付费 API。

## H1 的 9 份独立答卷

| 工作流 | 首选命中 | 前三命中 | 交卷前核实三代回调 | 库内修复通过 | 交卷中位数 | 其中工具中位数 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A 纯源码 | 2/3 | 2/3 | 无动态材料 | 2/3 | 77.5 秒 | 0 秒 |
| B 源码和默认 Meta MemLab | 0/3 | 1/3 | 0/3 | 1/3 | 87.8 秒 | 18.3 秒 |
| C 在 B 基础上加 Memory Lab | 3/3 | 3/3 | 3/3 | 3/3 | 147.7 秒 | 24.1 秒 |

- [逐次记录](results.json)含 19 次独立浏览器会话。旧版和上游修复版对照各 1 次、共享默认采集 3 次、B 额外采集 2 次、C 追踪和独立路径核对共 6 次、补丁复验 6 次。九份答卷均在预算内。C 通过预登记门槛。
- 按同轮交卷时间相减，再取三个差值的中位数，C 比 A 多 37.4 秒，比 B 多 64.6 秒。C 对 A 的三次差值为 +88.6、+37.4、+33.4 秒。时间包括预采、取材、分析和交卷，不含后续构建与复验。各组中位数直接相减会得到另一组数字。工具中位数单独计算，已计入交卷耗时。
- [两位子代理的判卷意见](h1-review.json)中，A 有 1 次、B 有 2 次将正常归档也判作错误。按[封存评分键](fixtures/H1/private/key.json)，字段 `peerBlame` 同时覆盖合法历史和主面板。三次扣分都涉及归档，无人误责活跃主面板。若只看是否列出正确的库内责任而不扣误责，A、B、C 分别是 3/3、1/3、3/3。
- 同三份答卷只改了宿主 `demo.js`，违反[原任务](locator.md)的范围限制，记 `invalid-edit`，没有进浏览器复验。修改宿主或退订可能是应用层变通办法，其效果未测。其余 6 份库内补丁全部一次通过，按实际复验为 A 2/2、B 1/1、C 3/3。统计全部提交时用表中分母。构建加复验后的完整耗时中位数依次为 116.8、125.0、153.9 秒，三个分母不同。

### 验到了哪条引用

独立出题子代理先冻结了[顺序和版本](fixtures/H1/private/selection.json)，随后在准备阶段中断。主评测方按原顺序补完本地界面与判分键，先封存再派发。定位会话和两名判卷者各用独立上下文。没有根据定位结果换题。

1. [CKEditor 5 Engine 控制结果](fixtures/CK-attempt/private/comparison.json)中，移除临时段落后，旧版 `74ca40a` 和修复版 `ed6d11e` 都残留 0 个指定视图元素。此操作没有复现缺陷，不评分。
2. H1 使用 [xterm.js 旧版](https://github.com/xtermjs/xterm.js/tree/02243173c2930366eb9ec54330fad515bc22edfe)和[相邻修复版](https://github.com/xtermjs/xterm.js/commit/62055522fb0590298da31c16d3eb0df6919d8bf8)的浏览器源码，嵌入本地双面板。构建时将库内模块引用改成相对路径，为含常量枚举的声明提供编译副本。未连接远程终端。主面板保持打开，预览切换两种输出后关闭，历史保留最近四份可读输出。旧版留下三个正式轮次的回调，上游修复版留下零个。主面板切换、历史内容与顺序、重新打开均通过。此处历史有上限，未验证内存无限增长。

C 组三次都自行选中 `tabs.active.update` 和 `tabs.main.update`。追踪在关闭后看到 `tabs.history[1..3] → _onBufferChange → _listeners[0] → update`。独立运行的路径核验又将每轮打开时的回调与关闭后的监听器逐一比对。三次均对应位置 `[1,0]、[2,0]、[3,0]`，排除暖机和主面板。两次采集各自在本次浏览器会话中核对身份，不跨进程比较对象编号。

旧版 [Terminal.ts](https://github.com/xtermjs/xterm.js/blob/02243173c2930366eb9ec54330fad515bc22edfe/src/browser/public/Terminal.ts#L191-L194) 在释放终端时漏掉了惰性创建的缓冲区接口中的事件。[BufferNamespaceApi.ts](https://github.com/xtermjs/xterm.js/blob/02243173c2930366eb9ec54330fad515bc22edfe/src/common/public/BufferNamespaceApi.ts#L15-L16) 创建了独立的事件发射器，[EventEmitter.ts](https://github.com/xtermjs/xterm.js/blob/02243173c2930366eb9ec54330fad515bc22edfe/src/common/EventEmitter.ts#L30) 将回调写入数组。B 组读到的默认报告经 `_core` 指向渲染节点，可用作另一条线索，未查实这三个回调。不能用本次默认报告的覆盖范围推断 Meta MemLab 的能力上限。

## 已有三题复判

原批次在 Chrome 159.0.8154.112 上执行，未重新交卷。基于 [冻结历史](../holdout-225/results.json) 和实际工具回执复核。历史结果重新导出后字节一致。两名独立判卷子代理的[逐项意见](recheck.json)与原定位和身份得分一致，没有把源码判断混入运行证明。

| 应用 | A 纯源码 | B 加默认 MemLab | C 再加 Memory Lab |
| --- | --- | --- | --- |
| DataTables | 3 次无动态证据 | 3 次看到正确路径 | 3 次核对完整身份 |
| Lexical | 3 次无动态证据 | 3 次只有旁证 | 3 次只有旁证 |
| vis-timeline | 3 次无动态证据 | 3 次看到正确路径 | 3 次核对完整身份 |

三组上轮均为 9/9 定位和 9/9 修复成功，原先按同题同轮配对的 C−A 中位数为 +45.1 秒，C−B 为 +23.4 秒。表格和时间轴上的增量在于将已经可见的路径对应到具体代际。B 的报告已有实测引用，不能将未覆盖三代身份解释成没有任何动态证据。三级证据和无材料分别记作 exact、path、other、none。证据与定位按同一答卷分别评分。

## Lexical 选错对象的原因

[已知题诊断](lexical-results.json) 和 [独立复核](lexical-vote.json) 使用 Chrome 159.0.8154.113。出题方已有的语义选择器从当前段落取出指定的加粗文本模型。附加观察只读取 Map 顺序、对象相等性和弱集合，对比原先答卷中试过的固定下标。正式次数排除暖机。该流程已知评分键，不计入自主定位成绩。

| 计数 | 旧版 | 上游修复版 |
| --- | --- | --- |
| 目标位置，从 0 开始，含暖机 | 3、5、7、9 | 3、3、3、3 |
| 下标 3与当代目标相同 | 0/9 | 9/9 |
| 下标 4与当代目标相同 | 0/9 | 0/9 |
| 不附加位置观察时的目标残留 | 9/9 | 0/9 |
| 附加位置观察时的目标残留 | 9/9 | 0/9 |

旧版两个固定下标各有 3/9 次重复取到了此前见过的对象。其余 6 次也未命中当代目标。只检查是否重复，仍会放过身份错配。修复版位置保持不变，因此固定位置可能在修复版上显得有效。打开时按模型键找到的 DOM 皆为页面中的加粗元素，但从未与对应的模型对象相等。

旧版三会话的 9 个目标在最终 GC 后都能经草稿状态表直接到达，正文状态表和草稿 DOM 表均未直接指向它们。12 次会话的正文编辑、撤销、草稿重做和重开检查全部通过。两版本中仍有存活的已移除 DOM 根，不直接归因于该模型引用。位置与路径核验明细保存在诊断汇总中，单靠原始 session.json 不能独立重建所有位置。

## 如何复核

[预登记](protocol.md) 固定了评测分工和评分边界。源码判卷者只看匿名候选、旧源码和原键。证据判卷者只看对象、引用主张及交卷前材料，另可读旧源码和判分键。评测脚本按原日志重建返回页，核对返回字节和 SHA-256，避免把未读分页或事后复验当作 Agent 看过的证据。评测方不提供历史成绩、补丁结果或分组名，但工具材料本身可能暴露分组。隔离靠独立上下文和限定命令，同机未做系统级权限隔离。

原机保留 `runs/evidence-next`、`runs/holdout` 的封存材料。以下命令在 PowerShell 仓库根目录执行。`regrade.mjs prior` 使用独立子代理已提交的判卷结果，`export` 复核真实浏览器回执、分组、预算和修复效果。只复核现有答卷，不会重做定位。

```powershell
node.exe experiments/evidence-next/regrade.mjs prior "runs/evidence-next/review-$(New-Guid).json"
node.exe experiments/evidence-next/study.mjs export "runs/evidence-next/results-$(New-Guid).json" H1
node.exe --test test/evidence-next.test.mjs
```

干净工作区须先安装锁定依赖。上一轮的三个应用和原始答卷不随本批重新生成。要单独复跑 Lexical 诊断，需要已按 [上轮流程](../holdout-225/README.md) 准备 E1 及 `admission.json`，再执行 `node.exe experiments/evidence-next/lexical.mjs`。保留原始成绩。

### 另开 H1 批次

在新检出中按顺序执行，每步检查退出状态。显式准备命令通过 Git 取得锁定版本。不要覆盖已有目录，不要把本页和判分键发给定位方。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
.\windows\preflight.ps1 -Manifest .\experiments\evidence-next\budget.json
if (Test-Path -LiteralPath runs/evidence-next) { throw 'Use a separate checkout' }
New-Item -ItemType Directory -Path runs/evidence-next | Out-Null
Copy-Item -LiteralPath experiments/evidence-next/fixtures/H1 -Destination runs/evidence-next/H1 -Recurse
node.exe runs/evidence-next/H1/private/prepare.mjs
node.exe experiments/evidence-next/study.mjs controls H1
node.exe experiments/evidence-next/study.mjs stage H1
```

每个编号只交给一个全新上下文，提供编号和 [统一说明](locator.md)。每轮 A 只看旧源码，B 增加默认 Meta MemLab 报告，C 在 B 基础上自选对象并核验竞争路径。每会话 420 秒、22 次读取、96 KiB 返回、12 KiB 单次提交。B、C 同轮使用同一份默认报告并扣同额预采成本。B 可再采一次，C 可分别调用一次 `trace` 和 `check`。独立配置的沙箱 Chrome 只访问本地回环，使用本地合成业务数据和 Standard 模式。每次一次暖机、三次正式关闭，收尾等 1000 毫秒，按冻结策略使用 250 毫秒等待和两轮 GC。未启用 MemSafe。

封存全部提交后，依次运行 `node.exe experiments/evidence-next/study.mjs blind H1` 和 `node.exe experiments/evidence-next/packets.mjs H1`。两个独立子代理分别按匿名编号在 `runs/evidence-next/H1/grade` 写 `votes.json`（rank、peerBlame、why）和 `evidence.json`（level、overclaim、why）。核对原补丁可隔离执行后，依次运行 `node.exe experiments/evidence-next/regrade.mjs H1`、`node.exe experiments/evidence-next/study.mjs assess H1` 和上面的 export。不同答卷会产生不同结果。

## 本轮验收

- 原机按日志重新导出 H1 和上一批的复判结果，文件摘要分别一致。用锁定的本地上游对象在新目录重建两题，CKEditor 的公开目录和修复版应用分别有 845、842 个文件，xterm.js 分别有 111、108 个文件，逐目录校验一致。没有重做定位。
- `pnpm.cmd run check` 和相关 51 项测试通过。Windows 全量 Node 测试 343/345 通过。`test/handoff.test.mjs` 的第 57、115 行两项均在创建文件符号链接时收到 `EPERM`。没有提升权限、调整系统或跳过断言。
- `runs/evidence-next` 中未发现原始堆快照。仓库只保存脚本、脱敏记录和判卷摘要。
