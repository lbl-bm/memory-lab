# Code - OSS 增补清单 v1

这是已知案例校准。原始 P01–P08、评分协议和历史结果来自 `6fc1218`，按 Git 对象保留在父目录。该目录的旧重放代码依赖旧分支的其他模块，本分支不执行旧重放。增补清单见 [cases.json](cases.json)，版本和判分线索见 [evaluator/key.json](evaluator/key.json)。候选 3 项，已知 Node 回归另列。MemSafe 关闭，所有项目均不计盲测分。

## 本机复跑

在 Windows 仓库根目录执行以下命令。可以追加 `-CaseId VS01`、`VS02`、`VS03` 或 `VS-R01` 单独运行。程序打印 `runs/vscode-addon-*/result.json` 的实际路径。

```powershell
.\experiments\decision\vscode-addon\run.ps1
```

入口仅消费本地材料。Memory Lab 沿用 windows/preflight.ps1、Node 24.13.0、pnpm 10.15.0 和系统 Chrome 158.0.8127.109。每个 Code - OSS 版本用独立 Node 子进程构建 Web 工作台，检查 .nvmrc 精确匹配。根目录、build、remote/web 分别用该 Node 自带 npm 离线执行 ci --dry-run --ignore-scripts。仅用构建所需的锁定包，校验 npm integrity。没有安装全部依赖，没有运行上游原生预安装脚本，没有验证桌面版 C++ 编译工具链或 Electron。

| 本地源码对 | Node | npm | build 锁内 esbuild |
| --- | --- | --- | --- |
| VS01 | 24.18.0 | 11.16.0 | 0.27.2 |
| VS02 | 22.21.1 | 10.9.4 | 0.25.5 |
| VS03 | 22.22.1 | 10.9.4 | 0.27.2 |

源码与工具链缓存未入 Git。若迁移机器，先按以下结构在本地准备，缺少材料时保留阻塞，不使用全局版本替代。

1. 在 runs/code-oss 放置 VS01 的 Git 对象库，在 runs/code-pairs 放置 VS02、VS03 的 Git 对象库。各自必须有评分材料中的两版提交和完整树，固定版第一父提交必须匹配。
2. 对每个提交用 git archive 导出 src、.nvmrc、根目录及 build、remote/web 的 package.json 和 package-lock.json 到 runs/完整SHA/。构建按 Git blob 校验实际输入，兼容 Windows 换行。
3. 将经官方 SHASUMS256 校验的 Windows x64 Node 发行包解到 runs/oss-tools/node-v版本-win-x64/。将 build 锁中 esbuild、@esbuild/win32-x64 及需要时 remote/web 锁中 @vscode/codicons 的原始 tgz 按 resolved 文件名放在 runs/oss-tools/。
4. Memory Lab 沿用自己的 pnpm-lock.yaml。公开 CI 只需运行 `node --test test/vscode-addon.test.mjs` 检查清单，不自动获取或构建 Code - OSS。

## 解释回执

每个版本每个开关启动 3 个独立 Chrome 会话。先关探针。只有 3 对均符合旧版残留、修复版释放及同伴正常，才运行同样的开启组。每会话 1 次暖机、3 次计分，返回后按原协议两次各等待 250 ms 并 GC，末尾再等 1000 ms 后重复采样。页面操作超时 10 秒，会话验收预算 120 秒。复用 runner.collectSample。每个会话检查主页面 V8 isolate 前后一致。使用临时浏览器配置和本机回环服务，Notebook Webview 使用独立的回环子域。未采堆。

- VS01 使用本地序列化器加载两个单元格。通过命令面板拆分、合并，撤销并重做合并，删除额外换行，再编辑同伴并撤销、重做、恢复。计分对象是每轮第一次拆出的视图，排除暖机、活动视图及历史模型。探索时省略合并的撤销重做，最后一代曾在 5 秒后仍可达，不能将正式结论外推到该动作。
- VS02 通过命令面板的 Compare Local Samples 调用内置 vscode.diff，使用键盘分屏、全关。记录暖机时的两个视图身份及存活集合，核验第一窗格复用，只比较后续新分屏的额外存活。末尾重新打开并核对两侧文本。
- VS03 使用本地 Timeline 提供器，打开资源管理器、展开 Timeline，在搜索与资源管理器之间快速切换，点击刷新并要求新条目可见。检查订阅容器、释放令牌和监听器增量。增量可能混有其他监听器，普通隐藏再显示不能证明连续可见的故障路径。
- VS-R01 仅检查归档是否存在。当前没有指定提交，无法核对固定版本或运行归档入口。不得用其他 Node 实验替代。

业务样本和对象观察由 Web 宿主及动作脚本提供，探针代码不读取题号或补丁。探针关闭仍保留独立 WeakRef，开启时另以现有 resource-observer 的弱身份核验同一对象。parity 只表示业务和目标身份对照。eventCoverage 为 false 时，资源事件记录不完整。此处没有运行匿名预测、完整引用链、自动源码定位、Meta MemLab 或独立评分。
