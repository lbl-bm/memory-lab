# 多实例与独立路径核验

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

使用有完整历史的独立干净检出。锁定 Node 24.13.0、pnpm 10.15.0、Chrome 159.0.8154.113、Meta MemLab 2.0.6。Standard，禁用 MemSafe。不要使用个人浏览器配置。首次准备仅下载校验过完整性的开源依赖和样本。用新检出保留已有本地回执。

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
