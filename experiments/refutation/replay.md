# 复核与重新派题

## 从已发布的回执重算

使用包含 `385bc0a` 历史的完整检出。Windows 本次环境为 Node 24.13.0、pnpm 10.15.0、Chrome 159.0.8154.113、Meta MemLab 2.0.6。所有题的应用和输入都在本地。安装项目依赖只需一次。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
.\windows\preflight.ps1 -Manifest .\experiments\refutation\budget.json
node.exe --test --test-reporter=spec "test/refutation*.test.mjs"
node.exe experiments/refutation/summary.mjs
```

汇总只读取归档，按题重算初稿和终稿的得分、工具时长、配对时间差和每次成功所耗总时间。`primary` 只含独立源码预试出现失败的正例。空数组表示没有可检验主要目标的题。`positiveArms` 给全部正例的描述性统计。两个结果共用同一反例，不得把这道题计两次。完整原始工单、日志和运行目录不打包，汇总并不重建未公开的原件。

## 从本地源码启动原版和对照

在干净检出根目录选择 P1、P2、P3、L1 或 L2。以下以 L1 为例。入口拒绝覆盖已有目录。复用本机已锁定依赖，不下载样本。补充批在 `runs/limits` 创建同一冻结版本的独立 Git worktree。请保留该目录直到不再需要本地回执。

```powershell
$case = 'L1'
.\experiments\refutation\prepare.ps1 -Case $case
if ($case.StartsWith('L')) { Set-Location -LiteralPath .\runs\limits }
$q = 'P' + $case[1]
$dir = "runs/refutation/$q"
$runner = 'experiments/refutation/study.mjs'
```

P1、P2 使用同名槽。补充批 L1、L2 在独立检出中使用 P1、P2 槽。P3 公开版正常，私有对照有残留。重跑输出的 official 3 0 始终按泄漏版、正常版排列。补充批需要另核验两种部分修复时，可在上述准备后运行 `node.exe "$dir/private/admit.mjs"`。该脚本只在私有目录产生独立对照回执，未对定位者开放。

## 预试与正式工单

每张工单只给新上下文 [locator.md](locator.md) 和十二位工单号。告诉定位者工作目录，补充批须指向独立检出中的脚本。使用其他 Coding Agent 时可将助手函数替换为同一 Node 命令和标准输入 JSON，保持预算与可见材料一致。代理只能通过这个入口取材。匿名是按任务上下文和取材协议隔离，并非操作系统权限隔离。

正例先完成 `pilot/deck.json` 中的三张独立源码工单。每张须同时有一次 lock 和一次 submit。使用以下流程做预试。P3 跳过预试，准备脚本已产生其正式工单。

```powershell
node.exe $runner pilot-blind $q
# 另一个独立上下文按下文填写 pilot/grade/votes.json，并检查补丁范围。
node.exe $runner pilot-assess $q
node.exe $runner pilot-classify $q
node.exe $runner stage $q
```

`prepare.ps1` 已创建 `pilot/assess`。直接使用底层脚本时也要先新建这个空目录。正式工单见 `deck.json`，每题 9 个新会话。三个组使用相同观察和等待预算，禁止把预试答卷或评分键带入。封存后运行以下命令。

```powershell
node.exe $runner blind $q
node.exe $runner packets $q
# 两位独立判卷者分别完成下方两份 JSON，再逐份检查补丁范围。
node.exe $runner audit $q
node.exe $runner assess $q
node.exe $runner regrade $q "$dir/review.json"
node.exe $runner export "$dir/results.json" $q
```

1. 源码判卷者只读对应协议、`private/key.json`、`public` 和随机混排的 `grade/claims.json`。以十位匿名号为键，将首个正确排序 `rank`（从 1 开始或 null）、正确排除 `clear`、误责 `peerBlame` 和理由 `why` 写入 `grade/votes.json`。预试同理，路径加 `pilot/`。补充题适用[两条路径的累计覆盖规则](limits/protocol.md)。
2. 实证判卷者只读对应协议、键、公开源码和 `runs/refutation/packets/<槽>-*.json`。以终稿匿名号为键写入 `grade/evidence.json`。每项包含 level（none、other、path 或 exact）、overclaim 和 why。exact 必须标 op（trace 或 check）及 member（主声明 0 或副声明 1）。未显示的分页内容、其他声明和复演不得补证。
3. 补丁只允许在公开业务库内修改。排除改变测试、清空历史、移除合法业务或读取外部信息的补丁后，才用受信本地应用运行复验。任何失败和弃判都须保留。工具没有提供系统级隔离来执行不受信任的任意代码。

这些题和判分键现已公开，后续复用属于已知回归。重新派题时耗时和判断不保证与本批相同。
