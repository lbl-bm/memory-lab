# Memory Lab 工具箱 1.1.0

用一个本地命令检查关闭后的对象，再用同一场景验证修复。开发者、能执行命令的 coding agent 和本地 MCP 客户端都可以使用。无需模型密钥或付费 API。

查看 [1.1 修复覆盖检查与验收](../docs/v1.1.md)和 [1.0.0 实测结果和证据边界](../benchmarks/frontend-v1/reports/README.md)。工具箱版本单独管理，原 CLI 保留自己的协议版本。

## Windows 快速复跑

在仓库根目录打开 PowerShell。`frontend-v1` 固定 Node 24.13.0、pnpm 10.15.0、Google Chrome 159.0.8154.59 和 MemLab 2.0.6。需要指定现有 Chrome 时，只在当前进程设置 `$env:MEMORY_LAB_CHROME`。版本不匹配时预检会停下。单项目 `inspect` 会记录实际浏览器版本。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
.\windows\preflight.ps1 -Manifest .\experiments\callback-identity\runtime.json
node.exe toolbox/cli.mjs --help
node.exe toolbox/cli.mjs build --suite smoke
```

安装包含开发依赖。已缓存时可在安装命令加 `--offline`。`smoke` 只需要仓库内的小样，会启动 24 个独立的 Chrome 会话。每个批次都写进新目录，不会覆盖上次结果。

**构建一个待评测版本**时，先准备一次公开源码，再执行 `build`。在已有缓存上可直接从第二条开始。

```powershell
node.exe toolbox/cli.mjs prepare
$batch = node.exe toolbox/cli.mjs build | ConvertFrom-Json
$batch.cases | Format-Table id,status,controls,parity,paired
node.exe toolbox/cli.mjs verify --batch $batch.directory
```

`prepare` 需要 Git 和 npm，显式获取六组上游版本与锁定依赖。`build` 默认跑 7 题。`build --suite full` 在本机已有四组大型缓存时跑 11 题。`batch --cases MAP02,CH01` 可单独复查。`list` 列出操作和分组。`verify` 读取本地回执并重算评分，无需启动浏览器。详见 [用例、版本与计分](../benchmarks/frontend-v1/README.md)。

## 检查一个项目

先跑不开探针的默认堆采集。以下命令可以直接复跑仓库内的面板小样。

```powershell
$before = node.exe toolbox/cli.mjs inspect --config toolbox/sample/before.json | ConvertFrom-Json
$after = node.exe toolbox/cli.mjs inspect --config toolbox/sample/after.json | ConvertFrom-Json
node.exe toolbox/cli.mjs review --session $before.directory
node.exe toolbox/cli.mjs compare --before $before.directory --after $after.directory
```

| `--mode` | 取证内容 | 合适的用途 |
| --- | --- | --- |
| `baseline` | 业务断言、弱引用终检和 DOM 线索 | 先确认操作、同伴和回收结果 |
| `heap` | 加三次堆采集、MemLab 默认报告和对象路径，未指定目标时采集服务身份变化 | 查关闭后实际持有者 |
| `probe` | 加资源和写入探针，跳过堆 | 已知回归或需要追查登记位置 |
| `combined` | 同时采集堆与探针 | 核对同一会话的回调、持有者与源码 |

如果需要核验写入，请对前后版本都加 `--mode combined`，并另跑 `baseline` 比较业务和存活结果。`--output <dir>` 指定父目录，默认是 `runs/toolbox`。`review` 会核对本地文件摘要，复算身份和探针排名。它能发现文件意外变化，不能证明文件来自可信作者。

### 换成自己的页面

复制 [before.json](sample/before.json) 和 [scenario.mjs](sample/scenario.mjs) 到项目的本地实验目录。配置示意如下。

```json
{
  "format": "memory-lab-project/1",
  "id": "my-dashboard",
  "root": ".",
  "entry": "entry.js",
  "scenario": "scenario.mjs"
}
```

- 所有相对路径从配置文件所在目录解析。`entry` 指定打包入口。可另给 `html` 主体片段和 `style` 文件。默认宿主是 `<main id="app"></main>`。工具箱只在回环地址提供当前内存中的 HTML、CSS 和 JS。局部源码标记限于受支持的写入形式。
- 已有本地服务可以改用 `"url": "http://127.0.0.1:3000/"`，移除 `entry`。此模式支持行为和堆检查。工具箱无法核验外部构建内容，比较会保留 `unverified-application`。手写 `revision` 不能代替运行代码核验。跨源请求、服务工作线程和 WebSocket 不适用于这条单页流程。
- 场景是可信 Node 模块，拥有当前用户权限。避免在项目来源不明时直接执行。`setup(page)` 打开基线。`assertBaseline(page)` 断言页面状态并返回可比较的对象。`action(page, n)` 打开和操作。`back(page, n)` 关闭并回到基线。失败时抛出异常或返回 `false`。第 0 轮暖机，第 1 至 3 轮计分，第 4 轮仅核对重开。
- 需要证明回收时，实现页面内的 `subject(role)`。`opened` 返回刚打开的实例。`peer` 返回同伴实例。该函数不能捕获 Node 变量。用 `peer(page)` 操作仍在使用的同伴并断言结果。不要为检查保留已关闭对象的强引用。`followup(page)` 可选。
- 未声明 `subject` 时，`heap` 和 `combined` 会在可信页面中尝试调用 `lab.services()`。这个只读函数应返回一个 Map，键是稳定的服务名。工具用 13 帧比较服务位置与对象身份。没有可用目录或观察不全时保留未知。新增 DOM 根节点仍单独记录。每阶段最多遍历 20,000 个元素、抽取 8 个新增根节点，超限见 `dom.limited`。
- 对于已明确绑定到补丁后版本的 CLI 配置，可在项目 JSON 中声明 `"role": "after"`。MCP 按操作员指定的 `--after` 绑定。两种检查都会将回执异步记为本机观察。带改动的 `verify-repair` 另记试跑。它们不计入正式修复数。详见[本地记录与关闭方法](../experiments/natural-repairs/implementation.md)。

### 读取证据

先读 `repairCoverage.message` 中的已解释引用、尚未解释引用与建议核验。`trigger` 表示工具找到了需要关注的证据。未声明释放契约时，即使观察到强路径，`status` 仍可以是 `unknown`。登记与清理位置来自匹配源码的调用，不能单独证明执行经过。

无目标时查看 `exitDiscovery.candidates`。每一项的 `slots` 可索引 `session.json` 的 `heap.paths`。身份帧在 `sidecars/capture/capture.json` 的 `exitFrames` 中。MCP 的 `memory_lab_evidence` 会返回前四个候选位置的逐代 `candidatePaths`。详见[无预设目标识别与证据限制](../experiments/exit-regression/discovery.md)。

1. 查看 `session.json` 的 `facts`。`role=retired` 是正式关闭代。`warmup` 和 `companion` 分开保存。`alive` 只代表等待和强制 GC 后的这次观察。
2. 本会话内用 `slot` 索引 `heap.paths`。`endpoint` 是默认报告的代表终点，`displayed` 包含中间节点。`observed-path` 是给定对象身份后的查询结果。弱边、条件边和截断路径不能作为完整的持有证据。
3. `probe.top` 给出至多三个带实例和源码摘要的写入或持有位置。核对 `probe.rank.outcomes` 的缺证原因、`counts` 的丢弃量和 `used` 的预算。`definition-hint` 仅指向函数定义。`registrations` 记录同一次登记的包装回调与原回调在当前堆路径上的匹配。缺少源码标记时保留“证据不足”。
4. `verified-for-declared-lifetime` 要求可比较的两个构建、同一场景、旧版三个实例存活、修复版三个实例释放、同伴继续工作和重新打开通过。这个结果只覆盖已声明的业务断言，无法自动证明补丁因果或整个应用不存在泄漏。

`inspect` 有堆时生成临时 A/B/F 三份快照。每份上限 256 MiB，要求可用空间超过 2 GiB。成功和可捕获失败时都清理本次临时目录。异常断电后应先核对残留目录的归属。本地 `sidecars`、路径名、属性和调用记录仍可能包含敏感信息。只分享审核过的摘要。

### Agent 与可选工具

- 普通命令输出一份 JSON，进度写到 stderr。退出码 0 表示命令成功或回归检查通过，1 表示错误或回归失败，2 表示批次不完整，3 表示两次运行未能证实释放。先检查 `status` 与 `unresolved`。`core --help` 直接委托原有 CLI，保留旧命令的输出和快照策略。
- 可直接把仓库内的 [通用操作说明](skills/memory-lab/SKILL.md) 交给 Agent。无需安装用户级插件。
- 本地 MCP 走 [stdio](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)。客户端启动 `node.exe`，参数如下。若工作目录不是仓库根目录，请使用绝对路径。

```json
["toolbox/mcp.mjs", "--before", "toolbox/sample/before.json", "--after", "toolbox/sample/after.json"]
```

只传 `toolbox/mcp.mjs` 时可调用 `memory_lab_info` 和 `memory_lab_cases`。绑定配置后可调用 `memory_lab_inspect`，参数示例为 `{"project":"before","mode":"heap"}`。`memory_lab_evidence` 接受 `{"project":"before"}`。两侧都已采集时，`memory_lab_compare` 比较进程内最新的一对会话。调用参数不能传文件路径、代码或网络地址。

- `node.exe toolbox/cli.mjs memsafe --input toolbox/memsafe/fixtures/request.json` 仅检查显式提供的虚拟 TypeScript 文件和生命周期声明。沿用 `3049bd1` 的静态流程，适配 Windows 虚拟路径及摘要导入。最多 12 个文件、256 KiB、6 跳。结果属于静态线索。MemSafe 默认关闭，不影响动态评分，也不包含责任检查 SDK 的验收。
