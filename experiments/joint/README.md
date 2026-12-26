# 多实例与独立路径核验

**这批新题里，Memory Lab 组和默认 Meta MemLab 组的定位均为 6/6，修复均为 3/6。** Memory Lab 组用自己的声明在 6 次中都查实了持有关系。相对默认 MemLab，每轮交卷多用 32.3 秒（同题同轮差值的中位数）。本轮支持在需要核对具体实例时使用动态工具。没有观察到稳定的定位或修复增益。

## 2026-12-27 冻结后新题

两个独立出题会话分别选取真实开源库的历史修复，用本地宿主复现实际 UI 操作。两题都使用第一个登记的候选。18 个全新定位会话只通过题面、旧源码和本组工具取材，不提供对象、补丁或答案。A 仅读源码，B 增加默认 Meta MemLab，C 再加 Memory Lab。每题每组 3 次，420 秒、22 次读取、96 KiB 返回、12 KiB 交卷。没有追加会话或重算成绩。每题另有两个独立会话判源码定位和动态证据，补丁由脚本原样执行。

| 新题 | 组别 | 首位 / 前三命中次数 | 修复成功 | 交卷中位 | 动态工具中位 | 构建 / Chrome 复验中位 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [J1 SlickGrid](j1-results.json) | A | 3 / 3 | 3 | 96.7 秒 | 0 | 205 毫秒 / 5.8 秒 |
| | B | 3 / 3 | 3 | 89.6 秒 | 19.7 秒 | 234 毫秒 / 5.8 秒 |
| | C | 3 / 3 | 3 | 135.9 秒 | 26.0 秒 | 216 毫秒 / 5.8 秒 |
| [J2 Paper.js](j2-results.json) | A | 2 / 2 | 0 | 72.8 秒 | 0 | 未进入构建 |
| | B | 3 / 3 | 0 | 107.0 秒 | 18.5 秒 | 未进入构建 |
| | C | 3 / 3 | 0 | 131.1 秒 | 24.0 秒 | 未进入构建 |

三组均无同伴误责。交卷计入预采和工具耗时，表内工具时间无需再加。C 相对 A、B 的配对交卷中位差分别为 J1 +46.6 秒、+44.4 秒，J2 +47.4 秒、+17.7 秒。合并两题为 +47.0 秒、+32.3 秒。会话并行，耗时包括推理、工具和机器调度。每道题只有一个缺陷，三次复跑不能当作三个独立缺陷。

相对 A，C 在一题多定位 1 次、一题持平。相对 B，C 两题定位均持平。修复两题三组均持平。只有 J1 达到[预定门槛](protocol.md)。未观察到哪一组在可应用的补丁中回收失败。所有未计成功的补丁原因见[逐份记录](unsuccessful-repairs.json)。

### J1 拖放分组

[SlickGrid 5.5.6 → 5.6.0](https://github.com/6pac/SlickGrid/commit/eb30086a93d61396bcd6702359a2a20c58acac09)，SortableJS 1.15.1。打开昨日表，拖动仓库列分组、折叠展开、关闭。今日表继续分组和取消，重开昨日表有六条原始记录。首次暖机按 DOM 顺序读取虚拟行，与屏幕顺序不同。出题者在正式取材前按屏幕行序检查六行完整内容，保留失败摘要。无探针对照旧版残留 3 个，上游修复版 0 个。

在 `Sortable.js:1169、1090`，注册数组持有投放区面板，面板的动态属性再指向拖放控制器。旧版 `slick.draggablegrouping.js:130、134` 清理两侧表头时遗漏了投放区控制器。九份补丁均通过实际回收、同伴和重开检查。

C 的 3 次查实都来自 trace。答卷 `7b3d199154` 首先选中了插件，独立复演显示插件身份不符。同次追踪中的第二声明选中了控制器，逐一对上三代注册表路径和今日同伴。此例显示联合核验能保留另一种选择的有效证据。另一次 check 因误写 `also.paths` 被拒，没有补采。B 的 3 份动态材料只证明路径。

[选题与判分键](fixtures/J1/private/key.json) · [匿名判卷](j1-review.json) · [身份复演](j1-audit.json)

### J2 路线编辑

[Paper.js 0.12.19 → 0.13.0](https://github.com/paperjs/paper.js/pull/2179)。点击新方案拐点改变走向，移除整个方案，保留现行路线并检查编辑、还原、像素和重开。无探针对照旧版残留 3 个，上游修复版 0 个。两道新题使用完整的上下游版本，单凭版本差异不能确定修复因果。

C 的三次 check 均从活动图层中排除了旧线，并在 `map → _selectionItems → @props` 逐一找到了三代 Path 与独立的同伴。旧版 `paper-core.js:3014` 按 ID 登记。移除组时，`4373–4400` 没有同步取消后代登记。三次预采和 B 的三次再采均未返回默认候选组。B 仍全部定位正确，不能把这些命中归因于动态报告。A 的一份答卷只引用宿主执行位置，未达到库源码定位标准。

九份补丁都在宿主 `demo.js` 里先取消选中再移除。协议只允许修库，这些补丁均在应用前被拒，实际回收效果未知。上游修复版通过不能替代代理补丁验收。定位说明禁止修改宿主，但没有明示宿主文件名。下一轮应在提交前标明可编辑范围，再用新题验证是否提高库内修复率。保留本轮原判。

[选题与判分键](fixtures/J2/private/key.json) · [匿名判卷](j2-review.json) · [身份复演](j2-audit.json)

动态判卷只看交卷前实际返回的页面。复演仅能否决，不能补充证据。动态材料可透露工具类型。完整查实要求同一会话、同一声明和逐代复演，现有评分程序只为 C 提供这一接口。因此该指标衡量指定工具的证据覆盖，不用于比较 Meta MemLab 的能力上限。

## 已知回归

基线 [035d5b6](https://github.com/lbl-bm/memory-lab/commit/035d5b69ac7a5e1eed18e537f690bfab66357309)。候选 `b3ba6ee` 通过两题后冻结 [5b1fc4c 的工具和协议](frozen.json)。每题每组各 3 个新会话。A 仅读源码，B 增加默认 Meta MemLab，C 在 B 基础上增加 Memory Lab。所有结果保留初判。

| 题目 | 首位定位 A/B/C | 修复 A/B/C | C 正确且查实，历史 → 本轮 | C 相对 A / B 配对交卷中位差 |
| --- | --- | --- | --- | --- |
| [R1 Select2](r1-results.json) | 3/3/3 | 3/3/3 | [1](../ownership/w1-results.json) → 3 | −0.1 / +28.8 秒 |
| [R2 Fabric.js](r2-results.json) | 3/3/3 | 3/2/3 | [3](../ownership/w2-results.json) → 3 | +39.0 / +4.6 秒 |

两题的正式旧版和上游修复版均为三代残留 3 → 0，同伴和重开正常。R1 三份 C 答卷均同时选了包装对象与原生元素。通过独立复演的目标是包装对象。R2 有一份 B 补丁无法唯一匹配原文，未进入构建。六次查实全部来自主对象的 trace。取材说明也同时更新，无法把差异单独归给第二组声明。各有一次 check 把共享 paths 放进 also，整次请求在采集前被拒，均未补采。

[R1 判卷](r1-review.json) · [R1 复演](r1-audit.json) · [R2 判卷](r2-review.json) · [R2 复演](r2-audit.json)

旧版整批拒绝的五份请求在真实应用中原样[重放](prior-paths.json)，不计分。37 条路径中，25 条完成检查，7 条缺字段，2 条遇到循环，3 条含禁用字段。12 条命中同伴，0 条命中退出实例。逐条返回可以排除错误猜测，不能据此推出正确责任边。两个样本准备好后可运行 `node.exe experiments/joint/replay-paths.mjs` 复查。

## 复核范围

- 两道新题均使用真实发行库和本地业务宿主。SlickGrid 核心末尾追加 CommonJS 导出，便于打包。未在生产产品上运行。四题在新目录按锁定包重建，公开目录和修复版应用文件均与运行版本逐字节一致。重建匿名包、重导判卷和成绩后与归档一致。新题 253 次取材中包含 30 次动态返回，复核未发现越时或动态页截断。
- 新题 6 次 check 中 5 次进入浏览器。按共享请求计，40 条路径中有 21 条完成检查，12 条缺字段，6 条遇到非普通记录对象，1 条遇到循环。主副对象不重复计数。第 6 次在浏览器启动前被拒。查看单份答卷的 `evidence.check.status` 和 `reason`，仅凭结果文件顶层的浏览器失败列表看不到这类错误。
- 四题各有一次无探针旧版和一次上游修复版对照。正式数据以每条记录中的会话摘要为准。原始堆未留存。`pnpm.cmd run check` 和 75 项相关测试通过。全量测试 388/390 通过。Windows 拒绝创建文件符号链接，`test/handoff.test.mjs` 第 57、115 行的两项测试返回 EPERM。未提权。

## 使用方法

[通用命令行](../../tools/ownership.mjs) 接受可信本地项目。项目需要公开 `lab.services()` 和业务同伴检查，不能预置评分目标。用 `node.exe tools/ownership.mjs --help` 查看参数。验证者根据旧源码给出声明。以下示例仅说明输入格式，服务及字段须换成本项目实际名称。

```json
{
  "opened": ["workspace", "views", "@get:current"],
  "peer": ["workspace", "views", "@get:pinned"],
  "also": {
    "opened": ["workspace", "views", "@get:current", "document"],
    "peer": ["workspace", "views", "@get:pinned", "document"]
  },
  "link": ["document"],
  "paths": [
    ["workspace", "history", "@items"],
    ["workspace", "preview", "@values"]
  ]
}
```

```powershell
node.exe tools/ownership.mjs --config .\project.json --selection .\selection.json --mode check --output ".\runs\check-$(New-Guid)"
```

- `check` 验证路径终点。每一条路径分别返回三代旧实例和同伴的状态。`unsupported-field`、`accessor` 和 `limit` 各自只影响当前路径。删除 `paths`，换用 `--mode trace` 和新目录，可以在同一组三堆中追踪两类实例。不同会话的编号不可互认。
- `also` 可省略。两组各自核验打开前、打开后、关闭后的活动范围及稳定同伴，各用 2048 步选择预算。只有一组时使用 4096 步。主声明或副声明失败时查看对应 `reason`。`link` 沿主对象的自有数据字段与第二个对象做严格身份比较。`links` 中 −1 表示同伴，0 表示暖机，1 至 3 表示正式轮。`opened` 和 `final` 分别表示操作后和收尾 GC 后的关系。
- 同时存活、退出活动范围或路径终点命中均不能单独说明哪一行代码有错。核对实际持有者、旧源码中建立或应解除强引用的语句、业务生命周期和同伴。证据不全应弃判。

## Windows 重建

使用有完整历史且包含四题回执的独立干净检出。锁定 Node 24.13.0、pnpm 10.15.0、Chrome 159.0.8154.113、Meta MemLab 2.0.6。Standard，禁用 MemSafe。不要使用个人浏览器配置。首次准备仅下载校验过完整性的开源依赖和样本。用新检出保留已有本地回执。按需把下方的 R1 换成 R2、J1 或 J2。仅核对归档可在安装依赖后执行 `node.exe --test test/joint-receipts.test.mjs`。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
.\windows\preflight.ps1 -Manifest .\experiments\joint\budget.json
$runner = 'experiments/joint/study.mjs'
$q = 'R1'
$dir = "runs/joint/$q"
if (Test-Path $dir) { throw 'Please use a fresh checkout.' }
$src = if ($q -in 'R1','R2') { "ownership/fixtures/W$($q[1])" } else { "joint/fixtures/$q" }
New-Item -ItemType Directory -Path $dir | Out-Null
Copy-Item -LiteralPath "experiments/$src/private" -Destination $dir -Recurse
node.exe "$dir/private/prepare.mjs"
node.exe $runner controls $q
node.exe $runner stage $q
```

按 [协议](protocol.md) 将每个编号和 [统一说明](locator.md) 分给全新定位会话。不要给定位者看本页、评分键、历史报告或其他会话。九份答卷封存后运行以下命令。

```powershell
node.exe $runner blind $q
node.exe $runner packets $q
```

独立判卷者分别读取 `$dir/grade/claims.json` 和 `runs/joint/packets/$q-*.json`，可参考协议、评分键和旧源码。按十位匿名编号在 `$dir/grade` 写出 `votes.json`（rank、peerBlame、why）和 `evidence.json`（level、overclaim、why）。exact 须注明 op 取 trace 或 check，member 取 0 或 1。检查补丁范围后逐份在隔离目录复验。

```powershell
node.exe $runner audit $q
node.exe $runner assess $q
node.exe $runner regrade $q "$dir/review.json"
node.exe $runner export "$dir/results.json" $q
```

`runs/joint` 存放本地匿名材料、浏览器回执和实验输入。原始堆不上传、不入库。新会话的选择、补丁和时间会有差异。
