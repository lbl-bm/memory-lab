# Agent 自选观察对象后，Code - OSS 的定位和修复结果

**Memory Lab 组三个独立会话都选对了对象、查实了强引用并定位到旧源码。** 同批纯源码组命中 1/3，加 Meta MemLab 默认报告后命中 2/3。三组首选与前三命中数相同，均未误责活跃同伴。历史 [1/3](../holder-v2/README.md) 单独保留。这是同一道已知题的受限复测，不能据此估算新题上的平均提升。

2026-12-21 在 Windows 上运行。基线 `e8faf25`，预登记 `4ef73f8`，定位入口 `12486a2`。九份提交都在 [预算](budget.json) 内。详见 [逐份判卷、观测、补丁复验和回执摘要](results.json)。

| Agent 可用材料 | 首选命中 | 交卷前查实责任引用 | 补丁通过本场景 | 定位并交卷 | 含构建和复验 |
| --- | ---: | ---: | ---: | ---: | ---: |
| A 旧源码 | 1/3 | 无运行数据 | 1/3 | 141.6 秒 | 157.6 秒 |
| B 旧源码和 Meta MemLab 默认报告 | 2/3 | 0/3 | 2/3 | 189.0 秒 | 204.6 秒 |
| C 与 B 相同，另可用 Memory Lab 自选对象和路径 | 3/3 | 3/3 | 3/3 | 228.0 秒 | 243.9 秒 |

时间列是各组三次的中位数。交卷时间包括读题、工具、分析和写补丁。按每轮两组耗时相减再取中位数，C 比 A 多 85.5 秒，比 B 多 42.1 秒。C 三次都先用三堆跟踪排除模型，再启动一次独立浏览器核验引用。核验会话分别用 8.1、16.5、8.1 秒，其中渲染进程内的路径检查往返只占 7、7、5 毫秒。B 第二轮还主动再采了一份默认报告，该轮 C 比 B 少用 23.9 秒。同机多个定位任务可同时进行，计时包含等待。小样本耗时受负载和 Agent 自主决策影响。

## 哪条引用有实证

[旧版](https://github.com/microsoft/vscode/tree/9ccad27a28926fc5dedebf2cba812fdbdbff53d4) 中，Agent 从工作台的 406 个服务中自行选择 `editorService.activeEditor`。打开 `draft.txt` 时记录弱引用。关闭三次并完成末次 GC 后，三个会话分别检查 8、8、5 条路径。

- 三次都在 `historyService.editorHistoryListeners._store` 的 Map **键**中找到了三代旧输入，分别占位置 1、2、3。位置 4 的 `notes.txt` 仍在使用。这里按对象身份核对，不按文件名或位置猜测。
- 可恢复的历史条目没有命中旧输入。编辑器输入缓存和活动编辑器观察表只命中了同伴。三个独立的模型跟踪会话均显示本次选中的三代文本模型或文件模型已回收。不同会话的对象编号不互认。
- [旧源码第 908 行](https://github.com/microsoft/vscode/blob/9ccad27a28926fc5dedebf2cba812fdbdbff53d4/src/vs/workbench/services/history/browser/historyService.ts#L908) 按原实例登记。[第 2189 行](https://github.com/microsoft/vscode/blob/9ccad27a28926fc5dedebf2cba812fdbdbff53d4/src/vs/workbench/services/history/browser/historyService.ts#L2189) 把它写成强键。一次性监听触发后只更新了可恢复的资源描述，原键仍在。此处直接观测的是最终引用，写入行来自源码核对和补丁复验。本轮没有采集写入时的调用栈。

B 三轮的默认展示分别有 3、2、3 组分离的界面对象，没有给出这条键引用的身份。B 的两次命中来自源码推断。A、B 合计三次未命中都怀疑并发解析导致模型引用计数泄漏，相关补丁在相同流程下都仍留三代旧输入。

## 修复范围和严格检查

旧版和 [上游修复版](https://github.com/microsoft/vscode/commit/c41c97899eaafc31571a0835f4be618bdfcc699e) 各跑一次，旧版残留 3 个，修复版 0 个。每份答卷只构建一次独立的旧版加补丁工作台。六份命中的补丁均回收三代旧输入。所有补丁都保住了同伴身份、编辑、撤销、返回和重开。六个检查时点都各有一条正常的 `draft.txt` 和 `notes.txt` 历史。

C 的第 2 份补丁改为只给类型化的历史条目登记监听。它通过本场景，但可能跳过资源描述销毁时第 941 行的历史排除检查。该设置变更场景未测。C 另两份都按原实例清理并保留历史更新。没有向上游提交代码。

**严格检查 0/21，运行期诊断检查 21/21。** 计入两次版本控制、三份共享采堆、一次额外默认采堆、六次自选工具会话和九次补丁复验。另两次早期启动预检未计入。运行期的页面错误、阻断、缺资源和关闭前控制台错误均为零。每次在 `BrowserContext.close()` 开始后记录一条 `join.stopExtensionHosts` 错误，消息摘要完全相同。原始严格检查保留失败。没有把该错误的根因归到业务代码。运行期诊断和补丁效果按[预登记条件](protocol.md)单独判断。

## 如何避免给答案

- 每轮随机分配 A、B、C 三个独立上下文。只开放问题现象、中立 UI 脚本、6,448 个过滤测试后的旧源码文件和该组接口。工作台去掉旧版评测专用的当前对象和候选服务列表。C 只能从按字母排序的服务目录中自己选对象、提出并验证竞争路径。评测方只在分开的控制与补丁复验进程里指定目标。隔离依靠取材命令和会话约束，同机未做系统级权限隔离。
- 每个会话 420 秒、22 次取材、96 KiB 返回和一次 12 KiB 交卷。B、C 每轮共享同一份未标目标的 Meta MemLab 2.0.6 默认报告，并各扣除全额预采成本。C 获得额外的核验接口和比较多条路径的提示。这里比较的是整套工作流程，无法拆出提示本身的贡献。没有评估 Meta MemLab 的所有自定义用法。
- 所有答卷先封存。独立出题方只看匿名候选、旧源码和原判卷键。主评另核提交前选择、身份结果和答卷证据。只以本题三次自主核验达到至少两次、没有误责且至少两份补丁通过为进展门槛。未改探针规则，未启用 MemSafe。
- Standard 模式使用 Chrome 159.0.8154.112 沙箱、独立临时配置、回环服务和本地文件。每次暖机一次、正式关闭三次，收尾等待 1000 毫秒，采样前两次各等待 250 毫秒再 GC。原始堆不保留。Memory Lab 用 Node 24.13.0 和 pnpm 10.15.0。两版 Code - OSS 分别核对 `.nvmrc` 和 npm 锁，使用 Node 24.18.0、npm 11.16.0，分别核验 4,316 个构建输入。未运行 Electron，未调用付费 API。

## 复核与另起一轮

在 Windows 仓库根目录用 PowerShell 执行。原批次的答卷、取材日志、构建、匿名判卷和各次 Chrome 回执保存在 `runs/oss-three`，不入 Git。`results.json` 保留分组、匿名编号、证据摘要、时间、提交和回执摘要值。只用原始材料重新计算，不启动浏览器。

```powershell
node.exe experiments/oss-three/export.mjs "runs/oss-three/review-$(New-Guid).json"
```

新检出需要先准备 [V1 本地夹具和锁定的工具链](../holder-v2/README.md)。本实验不会自动下载 VS Code。只能在尚无 `runs/oss-three` 的独立工作区启动新一轮。保留已有目录和历史记录。依次运行以下命令，每一步都应先检查退出状态。

```powershell
.\windows\preflight.ps1 -Manifest .\experiments\oss-three\budget.json
node.exe experiments/oss-three/build.mjs stage
node.exe experiments/oss-three/desk.mjs stage
node.exe experiments/oss-three/assess.mjs controls
node.exe experiments/oss-three/run.mjs mem mem mem
```

1. 查看控制组的 `score.json`。确认旧版三次残留、官方修复三次释放、同伴和重开正常。把上一步三个不同的 `mem-...` 目录名按顺序传给 `node.exe experiments/oss-three/deck.mjs`。
2. 每个编号交给一个独立的新会话。只给编号和 [定位说明](locator.md)。不要给本页、分组、评分材料、其他回答或历史上下文。取材按 [冻结协议](protocol.md) 计费。只能复跑方法，不能重现原来的独立回答。
3. 封存九份提交后，用 `node.exe experiments/oss-three/blind.mjs` 生成匿名题卷。独立判卷人用 V1 评分键和旧源码对照 `grade/claims.json`，按匿名编号写 `grade/votes.json`，每项含 `rank`（1 到 3 或 null）、`peerBlame` 和 `why`。同时独立核对取材日志、实际选择、身份结果与答卷引用的证据，按编号写 `grade/audit.json`，每项含布尔值 `proof` 和 `review`。两项都是人工复核，导出器不会代替判卷人看源码。
4. 检查提交的源码改动是否适合在本地隔离运行。用 `node.exe experiments/oss-three/assess.mjs` 对每份补丁独立构建与复验。原样精确替换，每份仅一次。用 `node.exe experiments/oss-three/export.mjs` 核查材料并导出 `runs/oss-three/report.json`。评分与诊断接受条件见 [协议](protocol.md)。

`pnpm.cmd run check` 和直接相关测试 43/43 通过。全量 `test/*.test.mjs` 通过 335/337。`test/handoff.test.mjs` 第 61、159 行因 Windows 文件符号链接权限报 `EPERM`，与上轮相同。未提升权限或修改系统配置。
