# Windows 复核

## 从脱敏记录重算

使用包含 `385bc0a` 的完整 Git 检出。在仓库根目录的 PowerShell 执行以下命令。汇总本身不下载源码，不启动浏览器，也不调用模型。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
node.exe --test --test-reporter=spec test/large-ui.test.mjs
node.exe experiments/large-ui/summary.mjs
```

同一工单的前后两份答卷各有封存摘要。`p*-results.json` 记录诊断、修改计划、补丁摘要、实际验证结果、计时和动作。`p*-review.json` 记录独立源码与实证判卷，`p*-audit.json` 是事后验证。`receipts.json` 记录各阶段的浏览器会话核验数与读取预算。汇总能检查公开记录是否一致，无法还原未公开的原始答卷或堆。

本轮 Windows 检查中，`pnpm.cmd run check` 通过，相关测试 96/96 通过。用 `node.exe --test --test-concurrency=3 --test-reporter=spec "test/*.test.mjs"` 检查全库，基线 404/406 通过，加入本批测试后 409/411 通过。两次都在 `test/handoff.test.mjs` 的第 57、115 行用例遇到 Windows 拒绝创建符号链接（`EPERM`）。这两项未通过，未提升权限或修改系统设置。

## 重新生成浏览器对照

从没有本批运行目录的检出执行。环境为 Node 24.13.0、pnpm 10.15.0、Windows Chrome 159.0.8154.113、Meta MemLab 2.0.6。脚本需要系统可用的 git、curl、tar。只有显式运行准备脚本才下载题目所需的 npm 发行包，并逐个校验 SHA-512。P1 用 Monaco 发布的 ESM 模块，保留源码版本引用，无需下载 Code - OSS 仓库。每道题的旧版与修复版均使用真实组件和本地页面。

```powershell
.\windows\preflight.ps1 -Manifest .\experiments\refutation\budget.json
foreach ($caseId in 'P1','P2','P3') {
    .\experiments\large-ui\prepare.ps1 -Case $caseId
}
```

`runs/scale` 是隔离检出。准备流程验证每道题的两个浏览器对照并产生 3 个新预试工单号，遇到已有题槽会停止。`official 3 0` 只表示旧版三代残留、修复版三代释放和声明的功能检查通过。`rebuild.json` 记录另一次干净检出复跑。首次 Monaco 探索性对照见 [首次操作](preflight/pair-4ZKDF5/host/scenario.md) 和 [首次回执](preflight/pair-4ZKDF5/summary.json)。

## 派题与判卷

```powershell
Set-Location -LiteralPath .\runs\scale
$q = 'P1'
$dir = "runs/refutation/$q"
$runner = 'experiments/refutation/study.mjs'
Get-Content "$dir/pilot/deck.json"
```

本批 P1、P2、P3 均为正例。依次把 `$q` 改为对应题号并更新 `$dir`。在隔离检出中对三道题都执行[预试与正式工单](../refutation/replay.md#预试与正式工单)中的正例命令与判卷流程。上一批跳过 P3 预试的说明只适用于上一批。判卷用[本批协议](protocol.md)。

每次只发一张工单，使用全新上下文。只发隔离检出中的 `experiments/refutation/locator.md`、该工作目录和工单号，不提供此文档、历史、分组或答案。完成所有预试分类后再正式派题，每题另开 9 个工单。按工单实际看到的动态页判卷，禁止用事后复演补分。现已公开的题目和答案只适合做回归。

原始运行目录对保留本轮本地数据的维护者可用。`node.exe experiments/large-ui/archive.mjs` 从仓库根目录按公开结果回查该目录的工单摘要、读取记录、浏览器回执、配置清理以及独立性。`pages.mjs` 事后重建 Monaco 工单的 `view` 和 `find` 返回内容，逐页核对裁切后的字节数及摘要。`sourcePages` 只列出包含完整写入语句或 URI 赋值语句的页面。`before` 表示初稿锁定前。该字段只能说明页面已返回，无法证明代理理解了语句，不用于打分。重新派题会得到不同编号、用时、答卷和回执，无法用新工单验证旧摘要。
