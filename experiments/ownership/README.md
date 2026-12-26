# 用业务特征找到应释放的实例

**Golden Layout 已知回归从 0/3 到 3/3。两道新题中，Memory Lab 有 4/6 次直接查实目标身份及责任引用。三组在两道新题上的定位和修复均为 6/6。** 这批结果支持按需核验有争议的持有关系。没有测出更高的定位准确率或修复成功率。

2026-12-27，以 `288457f` 为基线。回归候选 `ef1ea07` 通过后，在 `192254e` 冻结了[观察器、取材接口、预算及计分实现](frozen.json)。实验只增加通用选择能力和说明，修复观察包装未透传 setup 和 back 返回值的问题。未增加针对应用的检测规则。可独立使用[命令行入口](../../tools/ownership.mjs)。

## 三组实测

| 案例 | 三组各自首选定位和修复 | B 仅有路径 / 完整 | C 仅有路径 / 完整 | C 达到门槛 | C 相对 A | C 相对 B |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| W0 Golden Layout 已知回归 | 均 3/3 | 3 / 0 | 0 / 3 | 是 | +29.4 秒 | −2.9 秒 |
| W1 Select2 新题 | 均 3/3 | 3 / 0 | 2 / 1 | 否 | +7.0 秒 | +44.3 秒 |
| W2 Fabric.js 新题 | 均 3/3 | 0 / 0 | 0 / 3 | 是 | +47.9 秒 | +2.7 秒 |
| 两道新题 | 均 6/6 | 3 / 0 | 2 / 4 | 1/2 题 | +31.3 秒 | +15.1 秒 |

A 仅看旧源码，没有动态材料。B 加默认 Meta MemLab，C 再加 Memory Lab 的自选观察。两列证据等级互斥。B 在 W2 有动态报告但没有任何候选组，记 other。完整证据必须在同一会话查实三代实例、退出、同伴和实际强边，且通过封存后的独立身份复演。此指标只描述这批实际取到的证据。B 的默认报告没有绑定指定目标，不能由此推断 Meta MemLab 的能力上限。

| 案例 | A 交卷 / 含复验 | B 交卷 / 含复验 | C 交卷 / 含复验 | B / C 工具成本 |
| --- | ---: | ---: | ---: | ---: |
| W0 | 108.3 / 115.7 | 138.2 / 143.8 | 137.7 / 143.4 | 18.1 / 24.3 |
| W1 | 114.4 / 121.0 | 99.0 / 105.7 | 133.8 / 147.2 | 20.0 / 22.0 |
| W2 | 107.3 / 113.2 | 144.2 / 150.2 | 157.1 / 162.9 | 19.6 / 21.8 |
| 两道新题 | 111.4 / 118.0 | 129.0 / 135.2 | 138.5 / 148.6 | 19.8 / 21.9 |

时间单位为秒。第二张表每一列单独取中位数，第一张表的增量先在同题同轮做交卷时间差再取中位数。交卷包含取材、预采、调用、等待、分析和提交。含复验列另加补丁构建和浏览器验证。未计出题、独立判卷与评分端复演时间。并行会话受同机负载影响，每组每题只有三次。

## 如何解读

- W0 的三个 C 会话全部用到了 `witness`。两道新题的六次追踪都没用到这个参数。因此本轮验证了通用工具箱在两类新应用中的实证能力，尚无新增子对象筛选语法跨产品复用的直接证据。更改同时涉及接口说明与实现，未拆分二者贡献。
- W1 的失败揭示了方向相反的选择错误。Agent 选原生节点或选包装对象都能看到相近的强引用链。下一轮值得让 Agent 在交卷前明确核对“缓存值本身”和“缓存值指向的内容”这两个身份，再判断哪一个才与清理语句对应。保留原判，不按结果回填。
- 新题 6 次 `trace` 均返回实际路径，但 6 次 `check` 中仅 1 次完成。另 5 次的某个段名不符合冻结版语法，导致同批其余查询也未执行。应在消耗一次核验机会之前明确提示不支持的段，并区分语法失败和实际未命中。没有放宽路径限制或重跑计分。
- 每题另有独立出题或既有封存键。每轮随机顺序，每份答卷有独立上下文，判卷者与出题者分离。每题两个匿名判卷者分别看源码主张和交卷前实际收到的动态页。工具材料本身可能暴露组别。隔离依赖上下文和限定命令，未在同机做系统级文件权限隔离。

[预登记](protocol.md)规定每次最多 420 秒、22 次读取、96 KiB 返回、一次 12 KiB 提交。B、C 使用同轮相同的默认报告并扣同额预采，B 可再采一次，C 可各做一次 trace、check。三个正式轮次前暖机一次，250 毫秒等待、两轮 GC、1000 毫秒收尾。C 需至少两次同时定位且自主证实、至少两次修复通过、零误责。三题均无同伴误责。所有 27 份答卷均在预算内。

## W0 已知回归与反例

[原始 0/3](../operation-identity/n1-results.json) · [新回执](w0-results.json) · [分开判卷](w0-review.json) · [独立复演](w0-audit.json) · [动作和判分键](../operation-identity/fixtures/N1/private/key.json)

同一稿件工作区中保留原稿和资料，反复打开校样组、切换页签、操作下拉菜单、关闭整组。继续使用原来两个版本的宿主兼容设置。Golden Layout 1.5.8 关闭后保留三代 Header，1.5.9 释放全部目标。三个 C 会话都自行选择 Header 作为目标，用活动页的配置识别它，直接看到 `document → jQuery mouseup → handler → bound_this → Header`，定位旧版 `goldenlayout.js:2333` 的登记和 `2486–2494` 的清理遗漏。B 的三次默认报告有正确路径，缺少指定三代实例的身份和退出。C 的两种不同选择声明在旧修两版共复演四次，含暖机在内每次 4 次目标和 6 次同伴均与隐藏评分对象严格相等。三组全部原样补丁通过，原稿、菜单、资料和重开正常。

另做[不计分的切页对照](switch-results.json)。在原始和本次 C 第一轮取出实际 `trace` 声明，同一个浏览器中用当前观察器并行读取两种声明。只切页时，旧选择的子对象在两版合计 6/6 次都离开原路径。新选择 6/6 次仍与活跃 Header 是同一实例。之后真正关闭整组，旧版保留 3 个、修复版 0 个。这个结果验证了两种选择表达的语义差异，不能将全部改善归因于某一行实现。首次额外试跑在切换后调用了要求批注页激活的判分函数，触发断言。随后改为切换前读取弱身份、切换后核对同一 Header 仍连接并切回原页。原始判分脚本、正式成绩及冻结文件均未改。

[独立 CLI 兼容测试](cli-smoke.json)沿用上轮 Lexical 的 check、Konva 的 trace 和本轮 W0 第一轮的两项声明。4 次独立 Chrome 的操作计数、目标存活和路径状态与原记录一致。不计入新题成绩。

## W1 · 动态配送表单

[逐次记录](w1-results.json) · [匿名判卷](w1-review.json) · [身份复演](w1-audit.json) · [判分键](fixtures/W1/private/key.json) · [上游修复](https://github.com/select2/select2/commit/0de98d99993db0d8b0da6ad01836a120060cb8fe)

Select2 4.1.0-beta.1 与 4.1.0-rc.0 是连续的 npm 预发布版。中转站动态加入、异步搜索并选中、重新展开、点外部收起后移除。到达站常驻。搜索只用 20 毫秒的本地异步返回。无探针旧版 3 个目标残留，修复版 0 个。搜索、切换、外部点击收起和重开均正常。

- 旧版 `select2.js:6055` 在生成的容器键下保存原字段的 jQuery 包装对象。`6011–6038` 销毁时清理了原字段索引，但漏掉容器键。九份首选均定位正确，九份补丁原样通过。此结果只覆盖声明的操作和目标，不代表所有其他缓存都已释放。
- B 三份有正确路径但未确认三代身份。C 三份均看到 `Utils.__cache → 容器键 → element`，其中一份直接追踪包装对象。其余两份又取了 `[0]`，实际追踪的是原生节点，包装对象和节点在旧修两侧均不相等。三次都有工程线索，只有 1/3 次符合完整实证条件，未达门槛。
- 两次额外 `check` 请求包含 `select2/utils`。该版本路径段的字符集不接受斜杠，整次调用在启动浏览器前被拒，输出为 `input or runtime failure`，没有重试。该限制影响的是附加路径查询。直接核验成功的答卷也遇到了这个限制，不能据此解释另两份的选择错位。

## W2 · 海报画布

[逐次记录](w2-results.json) · [匿名判卷](w2-review.json) · [身份复演](w2-audit.json) · [判分键](fixtures/W2/private/key.json) · [上游修复](https://github.com/fabricjs/fabric.js/commit/a0a4d772727b3b1b4e7e4af705c2d5e1bac326f4)

出题时排除了和 MAP02 重复的 Leaflet 操作，没有派发或计分。Fabric.js 初次构建无法为虚拟服务端模块生成摘要，两版均改用实文件作为浏览器环境的守卫。成功会话未执行守卫，未修改上游发布代码。1.4.13 删除场次文字后残留 3 个目标，1.5.0 为 0。画布实际点选和像素颜色变化、标题恢复、装饰保留与重新打开均通过。

三个 C 会话都直接观察了画布活动对象集合中的场次文字。三代 IText 均退出画布，旧版 `fabric.js:20766–20771` 写入的静态 `IText.instances` 仍有索引直接指向每代实例。三种声明在旧修两侧共六次复演均核验通过。独立 check 另一次调用中，三份请求都包含受限路径段 `constructor`，在取证前被拒。完整证据来自 trace，未将未执行的 check 计入。B 每次返回零个默认候选组，未检出不表示没有持有关系。

## 验收范围

三题计分导出分别包含 23、21、20 个通过严格检查的浏览器会话，含无探针对照、共享默认报告、额外取证和补丁复验。另有 14 次按声明去重的评分端身份复演、两次成功的切页反例和四次 CLI 检查。正式导出不含额外校准。所有原样补丁各复验一次，全部满足该题指定的回收和业务断言。相邻发布版还包含其他改动。结论仅覆盖本地合成业务动作和已核验对象，不涵盖整款应用。

W1、W2 在独立目录从锁定包重建，公开目录和修复版应用分别核对 10 与 7 个、8 与 5 个文件，字节均相同。三题的匿名材料按实际日志重建，判卷摘要、成绩重新导出后与仓库文件完全一致。`runs/ownership` 未发现原始堆文件。

`pnpm.cmd run check` 及相关测试 83/83 通过。全量测试 367/369 通过。`test/handoff.test.mjs` 第 57、115 行两项受 Windows 文件符号链接权限限制，返回 EPERM，未提权或修改系统。

## 在其他前端项目使用

入口是 `node tools/ownership.mjs --help`。只运行可信本地项目。使用 [toolbox 项目格式](../../toolbox/README.md) 和无预设 `subject` 的场景，页面通过 `lab.services()` 提供应用原本的服务根。场景实现 setup、action、back、assertBaseline 和 peer，并自行断言业务行为。命令读取 JSON，写入一个全新目录，失败返回非零状态。CLI 与正式 C 组使用同一观察器、Chrome 版本和回收策略。

举例说，应用的工作区服务包含多个面板，面板的子视图上才有可识别的业务字段。可以用下面的 `selection.json` 直接跟踪面板。字段名称仅示意，需从实际项目确定。

```json
{
  "opened": ["workspace", "panels", "@items"],
  "peer": ["workspace", "panels", "@items"],
  "witness": ["view", "metadata"],
  "where": {"kind": "preview"},
  "peerWhere": {"kind": "resident"}
}
```

- `opened` 和 `peer` 是要验证的对象本身。必须选择与相应清理语句有直接关系的实例。子对象可替换或被合法接手。`witness` 是从候选对象开始的一到十六段自有字段，只筛选，不改变身份。`peerWitness` 省略时沿用 `witness`。没有这两项时，条件就在候选本体上检查。拒绝读取 getter。
- 对象路径支持自有字段、`@items` 数组、`@values` 或 `@keys` 的 Map 遍历、`@set`、`@get:键`、`@lookup:字段` 和可选的 `keysIn`、`peerKeysIn` 活动索引。范围要覆盖所有合法活动位置。只有一个新进入且通过筛选的对象时才取样，跨轮不允许复用，常驻同伴也不得被替换。
- 用 `trace` 取得三代对象的持有路径。用 `check` 时在声明中另加 `paths`，例如 `[["workspace","cache","@values"],["workspace","panels","@items"]]`，最多八条。两种调用分别创建隔离会话，禁止跨会话比较对象号。检查报告中的身份匹配、存活、路径、同伴、重开和脚本摘要。观察器只跨操作保存弱身份和计数。
- `left-scope` 仅表示退出所选范围。对象从数组首位移到末尾会离开首位，但仍在数组内。另需验证业务动作确实结束了实例生命周期。`still-in-scope` 也不等于泄漏。路径缺失、匹配不唯一、选择错误、采样不足均不能确认责任。实际源码写入或清理语句仍须另行核实。

```powershell
node.exe tools/ownership.mjs --config .\project.json --selection .\selection.json --mode trace --output "runs/trace-$(New-Guid)"
node.exe tools/ownership.mjs --config .\project.json --selection .\check.json --mode check --output "runs/check-$(New-Guid)"
```

本地保留 `selection.json`、`result.json`、`outcome.json` 和会话摘要。它们可能含页面文字及本机路径，发布前请脱敏。原始堆只在本地临时使用。

## 复核和复跑

使用有完整 Git 历史的 Windows 检出。Node 24.13.0，pnpm 10.15.0，Meta MemLab 2.0.6，沙箱 Chrome 159.0.8154.113，Standard，MemSafe 关闭。未调用付费 API。先安装锁定依赖并预检，检查每一步的退出码。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
.\windows\preflight.ps1 -Manifest .\experiments\ownership\budget.json
node.exe --test test/ownership-selection.test.mjs test/ownership-cli.test.mjs test/operation-receipts.test.mjs
```

原机保留未公开的答卷、操作日志和浏览器回执。以下命令在原机重新构造定位者实际看过的动态页面，校验返回字节与哈希，再次导出判定。新检出只能直接核验已提交的摘要和评分一致性。

```powershell
$runner = 'experiments/ownership/study.mjs'
foreach ($q in 'W0','W1','W2') {
  node.exe $runner packets $q
  node.exe $runner regrade $q "runs/ownership/review-$(New-Guid).json"
  node.exe $runner export "runs/ownership/results-$(New-Guid).json" $q
}
```

在独立检出另开实验。设定 `$q`，W0 从既有 N1 构建，W1 和 W2 从各自夹具构建。显式 prepare 命令下载锁定的上游包。不要在已有数据的目录重新派题。确保 Git 中冻结的对象和工作区一致。上一批 `operation-identity` 结果直接用仓库测试复核。旧版冻结脚本的精确复跑需要单独检出 `288457f`。

```powershell
$runner = 'experiments/ownership/study.mjs'
$q = 'W0'
$dir = "runs/ownership/$q"
if (Test-Path -LiteralPath $dir) { throw 'Use a fresh checkout' }
$src = if ($q -eq 'W0') { 'operation-identity/fixtures/N1' } else { "ownership/fixtures/$q" }
New-Item -ItemType Directory -Path $dir | Out-Null
Copy-Item -LiteralPath "experiments/$src/private" -Destination $dir -Recurse
node.exe "$dir/private/prepare.mjs"
node.exe $runner controls $q
node.exe $runner stage $q
```

按输出顺序将每个编号与 [统一说明](locator.md) 分给全新上下文。不能给定位方看本页或任何判分文件。九份封存后执行 `node.exe $runner blind $q` 和 `node.exe $runner packets $q`。独立源码判卷者仅读该题 `grade/claims.json`、旧源码、判分键和协议。独立实证判卷者仅读对应匿名包、旧源码、判分键和协议。按十位匿名编号分别在 `$dir/grade` 记录 `votes.json`（rank、peerBlame、why）和 `evidence.json`（level、overclaim、why）。确认补丁只对可信本地业务做安全改动后，依次运行 `node.exe $runner audit $q` 和 `node.exe $runner assess $q` 各一次，再执行上面的 regrade 和 export。各次答案可能不同。

W0 准备好后，可以单独执行 `node.exe experiments/ownership/switch-control.mjs` 重做额外切页反例。用下面的已知答卷示例在命令行重放一次观察，不能把该声明提供给正式定位者。

```powershell
$src = Get-Content -Encoding UTF8 -Raw experiments/ownership/w0-results.json | ConvertFrom-Json
$sample = $src.studies[0].records | Where-Object { $_.arm -eq 'C' -and $_.round -eq 1 }
$file = "runs/ownership/input-$(New-Guid).json"
[IO.File]::WriteAllText((Join-Path $PWD $file), ($sample.evidence.trace.selection | ConvertTo-Json -Depth 20), [Text.UTF8Encoding]::new($false))
node.exe tools/ownership.mjs --config runs/ownership/W0/public/project.json --selection $file --mode trace --output "runs/ownership/manual-$(New-Guid)"
```
