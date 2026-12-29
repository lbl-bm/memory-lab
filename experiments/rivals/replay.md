# Windows 复跑

## 重算已封存结果

在仓库根目录运行。重算不访问网络，不运行浏览器或调用模型，使用已发布的小型记录。

```powershell
node.exe experiments/rivals/summary.mjs
node.exe --test --test-reporter=spec test/contrast.test.mjs "test/rivals*.test.mjs"
```

`pilots.json` 包含独立源码预试和正式入选顺序。`r*-results.json` 是两稿摘要、原始答卷哈希、取材情况、补丁哈希和实测结果。`r*-review.json` 来自匿名源码判卷及动态证据判卷。`r*-audit.json` 仅用于否决与评分对象不相符的动态声明。`receipts.json` 核对两稿、预测时间、实际会话与失败阶段。在保留本轮原始运行目录的机器上可另运行 `node.exe experiments/rivals/archive.mjs` 交叉核验。仅靠公开摘要无法重建所有未发布的材料。

## 从独立检出运行浏览器

需要完整 Git 历史，Windows、Node 24.13.0、pnpm 10.15.0、Chrome 159.0.8154.113、git、curl、tar。浏览器沙箱保持开启。预检使用原有依赖锁。准备脚本会下载每题登记的发行包并核对完整性。请在没有 `runs/rivals` 的独立检出执行。已公开的题只能用作回归。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
.\windows\preflight.ps1 -Manifest .\experiments\refutation\budget.json
$pilots = (Get-Content experiments/rivals/pilots.json -Raw -Encoding UTF8 | ConvertFrom-Json).pilots
foreach ($case in $pilots) {
    .\experiments\rivals\prepare.ps1 -Case $case.q
}
```

`study.mjs` 通过原核验器检查冻结采集与评测脚本，再将本轮工单入口装入 `runs/rivals`。只调整模块路径、工具权限、预采计价、预测登记和导出。原有采集和浏览器等待代码不变。每次执行都核对入口摘要。`official 3 0` 表示上游对照通过，不是代理得分。若只想检查三组权限、一次性封存和收费，可在另一个空检出中单独运行 `node.exe experiments/rivals/smoke.mjs`，该命令会占用自己的运行目录。

## 预试与正式测试

每张工单使用新上下文。只给定位者[原工单说明](../refutation/locator.md)、仓库根目录和十二位工单号，告知把命令路径改为 `experiments/rivals/study.mjs`，以 `lock` 返回的权限为准。不提供本说明、其他工单、分组、评分材料或历史报告。三组同样先看旧版和操作。C 组在锁定后先用 `contrast` 封存反证计划。其他 Coding Agent 可通过同一命令用标准输入发送 JSON。

```powershell
$runner = 'experiments/rivals/study.mjs'
$q = 'R1'
$dir = "runs/rivals/$q"
Get-Content "$dir/pilot/deck.json"
# 三张全新源码工单都已交卷后执行
node.exe $runner pilot-blind $q
# 另请独立判卷者完成 pilot/grade/votes.json，逐份核查修改范围
node.exe $runner pilot-assess $q
node.exe $runner pilot-classify $q
```

对每题执行上述步骤。按[预登记规则](protocol.md)和 `select.mjs` 的纯函数对新预试结果分层，不覆盖原始 `pilots.json`。重新派发不保证答卷、时间或预试分层相同。按已发布题复跑正式对照时，针对入选的每个题号执行下列步骤。

```powershell
node.exe $runner stage $q
Get-Content "$dir/deck.json"
# 另开九张正式工单，全部封存后执行
node.exe $runner blind $q
node.exe $runner packets $q
# 独立判卷，并核查所有补丁只改库代码，未绕开业务断言
node.exe $runner audit $q
node.exe $runner assess $q
node.exe $runner regrade $q "$dir/review.json"
node.exe $runner export "$dir/results.json" $q
```

判卷沿用[原格式](../refutation/replay.md#预试与正式工单)。源码判卷者只看协议、题目的 `private/key.json`、公开源码和匿名 `grade/claims.json`。实证判卷者只看协议、同一评分依据、公开源码及 `runs/rivals/packets/<题号>-*.json`。两人均不得访问分组和复验。未经检查的第三方补丁不可直接执行。

两题的匿名材料包都生成后，执行 `node.exe experiments/rivals/predictions.mjs`。另请未参与作答的复核人按照[反证复核规则](secondary.md)核对六份计划和实际送达的证据。复跑时将复核结果另存到本轮运行目录，保留已发布的 `contrast-review.json`。
