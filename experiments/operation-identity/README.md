# Agent 自选实例与生命周期核验

2026-12-26，在 Windows 上以 `1d2661b` 为基线。保留 [Lexical 原始 0/3](../holdout-225/results.json)。本次先跑已知回归，再冻结 [da942ec 的实现与预算](frozen.json)，随后独立出题。回归候选提交 `99d1a46` 与冻结版本的工具和评测实现摘要相同。未改变智能探针事件规则、堆筛查器或 MemSafe。新接口在本次实验的 Agent 取材入口 `desk` 中提供。

## 工具验证什么

Agent 在旧源码中自行选择业务入口、活动范围、对象特征和参照同伴。工具只接受只读声明，不运行 Agent 提交的脚本。`trace` 观察强引用，`check` 在独立会话中比较竞争路径终点和实际对象。禁止跨会话比对对象编号。

- 操作前记下所选范围内的弱身份集合。打开后按字段匹配，必须恰有一个新进入的对象。原对象只改字段、多个候选、复用旧目标、身份与同伴重叠、同伴被替换或遍历超限都不给成功回执。
- 可以沿数据属性、数组、Set 或 Map 遍历。支持用对象字段回查 Map 和用另一份活动索引限制键范围。遍历中使用临时集合，跨操作只保留 WeakSet、WeakRef 及计数。完整语法见 [观察器](observe.mjs) 和 [取材说明](../holdout-225/desk.mjs)。
- 关闭后核对对象是否还在所选范围。`left-scope` 只表示退出这条路径。对象换了位置也会离开原下标，不能据此证明退出业务。`still-in-scope` 也可能只是观察了合法缓存。判卷者必须结合实际业务关系、同伴和操作验证生命周期。入组选用失败时抛出异常的界面断言，不能依赖 `setup` 或 `back` 返回 false，冻结版的观察包装不会传递这两项返回值。
- 把 Agent 在交卷前自行查实的路径，与交卷后按隐藏判分键复演的身份分开保存。复演在同一次浏览器执行里严格比较声明对象与隐藏对象，随后释放临时句柄。对相同声明合并复演，复演次数不等于定位会话数。源码判卷、运行证据判卷、库内补丁构建和回收复验分开进行。

## 同预算成绩

**两道新题中，Memory Lab 完整查实了 Konva 的三代目标，Golden Layout 只查到正确路径。** 两道题三组都已首选命中并修复，未测出更高的定位或修复成功率。建议把动态核验用在需要区分多个合理持有者的场景。下一步应检查被观察对象与责任引用直接指向的对象是否一致，并为二者分别注明生命周期依据。

| 题目 | 三组各自首选、前三和修复 | B 路径级 / 完整 | C 路径级 / 完整 | C 达到门槛 | C 相对 A | C 相对 B |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lexical 已知回归 | 均 3/3 | 0 / 0 | 0 / 3 | 是 | +16.6 秒 | −3.7 秒 |
| Golden Layout 新题 | 均 3/3 | 3 / 0 | 3 / 0 | 否 | +47.1 秒 | +41.3 秒 |
| Konva 新题 | 均 3/3 | 0 / 0 | 0 / 3 | 是 | +49.4 秒 | +22.1 秒 |
| 仅合并两道新题 | 均 6/6 | 3 / 0 | 3 / 3 | 1/2 题 | +48.3 秒 | +24.4 秒 |

A 只看源码，无动态材料。B 增加默认 Meta MemLab，C 在相同报告上增加 Memory Lab 的自选观察和核验。路径级和完整互斥，未列出的 B 答卷只有旁证。三组均无误责。覆盖率反映本次实际取得的证据，默认报告没有预先绑定目标，不能据此推断 MemLab 的能力上限。

| 题目 | A 交卷 / 含复验 | B 交卷 / 含复验 | C 交卷 / 含复验 | B / C 工具用时 |
| --- | ---: | ---: | ---: | ---: |
| Lexical | 117.6 / 123.5 | 137.6 / 143.5 | 136.5 / 142.3 | 17.9 / 23.8 |
| Golden Layout | 102.1 / 107.8 | 107.9 / 113.7 | 149.2 / 155.0 | 18.7 / 32.5 |
| Konva | 94.5 / 100.2 | 119.6 / 125.4 | 143.9 / 149.8 | 18.5 / 24.5 |
| 仅合并两道新题 | 95.0 / 100.8 | 118.4 / 124.2 | 148.0 / 153.8 | 18.6 / 26.6 |

单位为秒，表中耗时均为各列独立中位数。上一表的增量先按同题同轮计算交卷差值，再取中位数。工具用时已计入交卷，含预采。含复验列再加原样构建和补丁复验。独立判卷、准备和去重身份复演另计，详见各题原始耗时。小样本在同机并发，时差会受到调度影响。

[预登记协议](protocol.md)要求 C 每题至少两次正确定位并自主查实，至少两次修复通过，零误责。每次 420 秒、22 次取材、96 KiB 返回、一次 12 KiB 提交。B、C 共享同轮默认报告并扣同额预采成本，B 可另采一次，C 可各用一次 `trace` 和 `check`。每个会话暖机一次、正式操作三次，250 毫秒等待、两轮 GC、收尾 1000 毫秒。环境为 Chrome 159.0.8154.113、Node 24.13.0、pnpm 10.15.0、Meta MemLab 2.0.6，Standard。

每题使用 9 个独立定位上下文，另由两名独立子代理分判源码和证据。首批两名候选出题者在登记前中断，接手的两名出题者分别独立选定、准备和封存 N1 与 N2。判卷者未参与出题和定位。依靠独立上下文和限定命令隔离，未做操作系统级的文件权限隔离。

## 已知回归 E1 · Lexical

[九次结果](e1-results.json) · [匿名判卷](e1-review.json) · [身份复演](e1-audit.json) · [原始判分键](../holdout-225/fixtures/E1/private/key.json)

从 [旧版 d10c4e6](https://github.com/facebook/lexical/tree/d10c4e6e55261b2fdd7d1845aed46151d0f06a8c) 到 [修复版 7ed7e89](https://github.com/facebook/lexical/commit/7ed7e89782a7af53077ceeaed45cc0aa82512dab)，无探针控制中三次正式关闭后的目标残留从 3 降至 0。在独立目录用锁定 Git 对象重新生成，公开目录 45 个文件和修复版应用 42 个文件均与评测副本逐字节一致。

三个 C 会话独立沿草稿活动树追到当前段落的第二个文本模型，核对文本并以正文模型作同伴。每轮在这条活动路径上观察到 0 → 1 → 0。草稿清空后，当前状态的节点表仍实际持有这三代模型。正常正文与撤销历史不足以解释这条强引用。B 读到的默认报告显示浏览器撤销栈和 DOM，缺少指定模型身份。

三个 C 会话的六次追踪与路径核验使用相同的观察声明。去重后在旧版、修复版各复演一次，分别用时 5.754 和 5.679 秒。每版含暖机在内 4 次目标、6 次同伴均与判分对象严格相等。三代目标仍是旧版全部存活、修复版全部回收。正文编辑、撤销、草稿重做、放弃与重开均通过。该项是已知回归，不能作为未见案例的成绩。

## 独立题 N1 · Golden Layout

[九次结果](n1-results.json) · [匿名判卷](n1-review.json) · [身份复演](n1-audit.json) · [封存评分键](fixtures/N1/private/key.json) · [上游修复](https://github.com/golden-layout/golden-layout/commit/23f8453d87448e9daeaa157843fbb8d1c10e747c)

稿件工作区保留原稿与资料，反复打开校样组，切换页签、展开并收起溢出菜单，再关闭整组。Golden Layout 1.5.8 的三个已关闭组的 Header 均存活，1.5.9 全部回收。每次关闭后都验证常驻组的切换和菜单功能，资料仍可读，重开正常。

初次运行 Chrome 对 `unload` 发出权限策略错误。两侧都在宿主 `demo.js` 将该 jQuery 事件映射到 `pagehide`，不改变评分所用的 `mouseup` 事件。两版原始发布包的库代码均保留。重新入组的浏览器错误和阻断均为零，另各有一条与该事件无关的构建警告。该题未覆盖窗口退出。两版发布包还包含其他修改。

- 9 份首选都命中了旧版 `goldenlayout.js` 的绑定和清理遗漏，9 份补丁均能释放目标且保留同伴功能。B 和 C 各 3 份看到了 `document → jQuery mouseup → handler → bound_this → Header` 的运行路径。B 只看到了部分目标。C 的路径覆盖三代，但直接跟踪的是各组活动页的 `config` 或 `componentState`。
- 选择的状态确实随业务操作出现和消失。即便不关闭组，只切换页签也可能使它退出观察范围。两种不同声明在旧修两侧分别复演，4 次都与真正的 Header 及其常驻同伴身份不相等，业务和目标回收结果仍与无观察时一致。两名判卷者分别给出源码命中和路径级证据，按原标准完整动态证实为 0/3。没有补选目标或重算成绩。
- 这暴露了另一个问题。工具可以检查所选对象是否属于本次操作，但还不能保证这个对象正好是应该负责解除引用的那一个。若将指向它的中间持有者作为责任主体，需要单独证明该中间对象的生命周期。

## 独立题 N2 · Konva

[九次结果](n2-results.json) · [匿名判卷](n2-review.json) · [身份复演](n2-audit.json) · [封存评分键](fixtures/N2/private/key.json) · [上游发布记录](https://github.com/konvajs/konva/blob/b836e3c6a0cdda3995e67a6f8a3acf62213e270b/CHANGELOG.md)

在路线卡片上预览正文底色。正文文字移入临时 Label，调整字号、还原、移回原容器，然后销毁临时 Label。保留常驻标题。Chrome 在 Konva 10.13.0 上观察到三代临时 Label 全部存活，10.14.0 上全部回收。两版均检查正文归位、文字和底色绘制、常驻标题随字号变化以及重开。两版包含多项上游改动，只能据此判定当前操作的回收差异。

- C 组三次都跟踪了正文文字当前的父对象，常驻参照是标题文字的父对象。每次开放预览后父对象换入，关闭后换出，宿主同时调用销毁。旧版 `lib/shapes/Label.js:58–62` 把绑定实例的方法挂到子对象上，换父后复用的 Text 仍通过 `eventListeners → fontStyleChange → handler → bound_this` 强持有之前的 Label。每次追踪都在同一会话中连到了三代已关闭目标。对这组声明在旧修两版分别复演，身份、同伴、业务和回收均与控制一致。
- 另一次独立 `check` 观察的是 `_sync` 回调。它在旧版可命中监听器，但回调本身与 Label 不是同一对象。修复版无法唯一解析这项同伴选择，报 `ambiguous-peer`。单独查询场景树也未提供有效结论。这些材料没有用来补足 Label 的身份证明。B 组只拿到其他对象的线索。
- 两道新题均为本地小型应用，使用原始 npm 发布库的可读 JS。正式补丁按提交内容原样复验。三组全部通过说明所测动作中补丁有效，未覆盖整个上游项目测试或其他使用方式。

## 验收记录

每题 23 个通过严格检查的浏览器会话，包括旧修控制、默认报告、定位工具和补丁复验。三题共 69 个。另有 10 个去重后的评分端身份复演会话，9 个完成，1 个在同伴选择时弃判。N1 的首次浏览器兼容问题不计入这两个数字。每题按日志重建 9 份匿名材料、重导评分及研究结果，逐文件摘要一致。独立重建 N1 的公开目录和修复版应用分别核对了 11 与 8 个文件，N2 分别为 68 与 66 个。运行目录未发现原始堆文件。

`pnpm.cmd run check` 及相关 61 项测试通过。Windows 全量 355 项中通过 353 项。`test/handoff.test.mjs` 第 57、115 行两项在创建文件符号链接时收到 `EPERM`。未提权或更改系统设置。

## 在 PowerShell 下复核

先在 Windows 仓库根目录检查锁定版本。Chrome 需要与 [预算文件](budget.json) 完全一致。全程使用本地样本、回环服务、独立配置和沙箱，禁用 MemSafe。原始堆只在采集期间存在。没有调用付费 API。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
.\windows\preflight.ps1 -Manifest .\experiments\operation-identity\budget.json
node.exe --test test/operation-identity.test.mjs test/operation-receipts.test.mjs
```

原机保留原始答卷和脱敏会话。将 `$q` 设为所需题号。以下命令按封存答卷和判卷结果重新验算。新检出没有这些私有文件，仓库内测试可以复核已导出的分数、预算与身份证据。

```powershell
$q = 'E1'
$runner = 'experiments/operation-identity/study.mjs'
node.exe $runner packets $q
node.exe $runner regrade $q "runs/operation-identity/review-$(New-Guid).json"
node.exe $runner export "runs/operation-identity/report-$(New-Guid).json" $q
```

## 在新检出中复跑

使用包含冻结历史的独立检出，勿覆盖原机的 `runs`。把 `$q` 设为 `E1`、`N1` 或 `N2`。显式 prepare 命令会下载对应的上游版本。每步检查退出状态。新定位者的选择和成绩可能不同。

```powershell
$q = 'E1'
$runner = 'experiments/operation-identity/study.mjs'
$dir = "runs/operation-identity/$q"
if (Test-Path -LiteralPath $dir) { throw 'Use a separate checkout' }
$from = if ($q -eq 'E1') { 'holdout-225' } else { 'operation-identity' }
New-Item -ItemType Directory -Path $dir | Out-Null
Copy-Item -LiteralPath "experiments/$from/fixtures/$q/private" -Destination $dir -Recurse
node.exe "$dir/private/prepare.mjs"
node.exe $runner controls $q
node.exe $runner stage $q
```

将每个编号和 [定位说明](locator.md) 单独交给一个新上下文。九份封存后，用下面的命令分别生成匿名主张和实际读到的动态材料。`packets` 会按取材日志重建实际返回页，校验字节数与摘要，未查看的分页不算证据。

```powershell
node.exe $runner blind $q
node.exe $runner packets $q
```

源码判卷者只看 `grade/claims.json`、旧源码、判分键和协议。证据判卷者只看该题 `packets` 文件、旧源码、判分键和协议。不得提供分组名、评分结果、其他答卷日志或补丁复验结果。工具返回内容本身可能显露分组。按匿名编号在 `$dir/grade` 写入 `votes.json`（rank、peerBlame、why）和 `evidence.json`（level、overclaim、why）。证据等级依次为 exact（三代目标、退出与强引用均查实）、path（有正确路径，缺身份或退出）、other（其他旁证）、none（无动态材料）。

确认补丁只涉及可隔离执行的本地应用后，执行一次身份复演和一次原样补丁复验，再按上节重新验算。复演按观察声明去重，仅能否决已有判断，不能给交卷前缺失的证据补分。

```powershell
node.exe experiments/operation-identity/audit.mjs $q
node.exe $runner assess $q
```
