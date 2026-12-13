# 运行前定位与成对请求对照

[测量和验收结果](REPORT.md) · [四类对照配置](manifest.json) · [原受控基座](../controlled/README.md) · [静态扫描源码](../../src/experiment/static.mjs)

使用 Node.js 24.22.3、pnpm 11.25.0。在仓库根目录安装根锁文件中的依赖，保留开发依赖以运行 Meta MemLab。

```sh
pnpm install --frozen-lockfile --ignore-scripts
node src/cli.mjs experiment run --manifest experiments/controls/manifest.json
```

一次调用运行合成请求和对照。具体测量见返回目录的 `review.json`。此入口不会访问生产服务、启动浏览器或自动修改源码。无需重跑即可核验保存的控制组、作用域、声明、输入哈希和机器报告。

```sh
node src/cli.mjs experiment verify --run experiments/controls/evidence
node --test test/paired-controls.test.mjs
```

### 先扫描再看建议

```sh
node src/cli.mjs experiment static --source experiments/controls/r1.ts
node src/cli.mjs experiment static --source node_modules/rxjs/src --filter subscribe
node src/cli.mjs experiment suggest --source experiments/controls/r1.ts
node src/cli.mjs experiment suggest --source experiments/controls/r1.ts --mapping experiments/controls/node-map.json
node src/cli.mjs experiment suggest --source experiments/controls/panel.ts --mapping experiments/controls/spa-map.json
```

单文件接受 .ts、.js、.mjs。目录模式只扫描普通 .ts 文件，跳过 .d.ts、符号链接、node_modules、dist、build 和 .git 子目录。显式传入依赖包的 src 路径可单独核对它。默认逐文件分析全部。选用 `--filter subscribe` 时仍会遍历和读取文件，只为含 subscribe 或 Unicode 转义的文件建 Program。纯文本预筛可能多选注释，跳过文件的语法错误也不会报告。存在解析错误的已分析文件会列在 errors 并令该次扫描失败。

建议入口只读取源码和映射，输出 JSON，`executed` 永远为 false。只有局部可疑点、文件哈希、函数、获取行和紧邻条件吻合才返回模板。触发条件、所有者、操作和业务预期需要外部确认。映射不全会列出缺失信息，过期的哈希或位置会报错。源文件改动后应人工重新核对映射。它不会加载目标模块、执行映射里的指令或把静态提示送入正式分析。

**本地 Node 样例**　[请求映射](node-map.json) 连接到 [openExport](r1.ts) 第 6 行。保留一个独立会话订阅，输入 `{"mode":"export"}`，另一路输入 `{"mode":"preview"}`。驱动按种子 217 生成含 64 个数值的请求对象，每次请求结束调用返回的关闭函数，保留待导出的任务直到完成。检查任务结果、同伴回调、回收后的身份和趋势。目标和同伴共存，先后触发 3 次目标请求，独立重复两次。执行本页首条 run 命令就能运行这些步骤和其他控制组。[建议输出](evidence/node-suggestion.json) 与 [实测结果](evidence/review.json) 分开保存。

**SPA 模板**　[页面映射](spa-map.json) 是为 [示例组件](panel.ts) 编写的假设。进入 `/docs/A`，保存文档内容摘要和选区并保持文档 B 活跃。点击 `[data-test=open-history]` 后在 `/docs/A?panel=history` 等待 `[data-test=history-ready]`。点击 `[data-test=close-history]` 返回 A，确认文档和选区一致并验证 B 仍能接收更新。等待请求结束和组件卸载，超时记未知。记录打开前、打开中、各次关闭后的回调身份与引用链。重复三次并复查，对照为只打开详情面板。[输出](evidence/spa-suggestion.json) 的路由和定位器均来自映射。只用假页面验证了状态顺序，没有浏览器或真实站点验证。

### 复跑规模测量

```sh
mkdir -p runs
node experiments/controls/scale.mjs
```

[脚本](scale.mjs) 生成独立临时语料并通过同一个 CLI 在新进程内测量，输出新目录中的 scale.json，结束后清除语料。扫描子进程老生代上限为 1024 MiB，单次超时 420 秒。机器资源读自 Linux cgroup v2。若已安装本地 RxJS 和 Tiptap 源码包，还会单独测量两包。补装可选 Tiptap 依赖使用 `pnpm --dir experiments/collaboration install --frozen-lockfile --ignore-scripts`。脚本不下载业务数据。

### 证据分层

版本 1.1.0 绑定 [原清单](../controlled/manifest.json) 的 SHA-256，继承其运行时、种子、载荷尺寸、阶段 GC 规则、轮数、重复和工具版本。成对请求驱动用一次目标调用和一个长寿命同伴替代原批次调度。每个变化只允许修改一个预先登记的因素，先用 `experiment validate --manifest experiments/controls/manifest.json` 查看展开结果。这个驱动只支持整轮运行和离线核验，旧版分阶段命令继续保留。

- [采集](evidence/controls.json) 分开记录 job、原始动作与快照摘要、观察到的 on/off/close/complete、独立弱身份和人工契约。每个控制组单独启进程，fresh 则每次请求启进程。
- [引擎报告](evidence/engines.json.gz) 只使用选定的同一组三堆。归档为 gzip 压缩的 JSON 数组，按采集顺序索引，未运行的条目为 null。工作区源码及源映射均未提供。保留 V8 运行时代码的天然可见性。
- [运行记录投影](../../src/experiment/controls-protocol.mjs) 仅统计匹配身份的在用注册。加入单独的 [手配声明](contract.json) 后，只有调用方已关闭且任务已结束的注册才计为过期。同伴拥有独立会话期限。两个引擎对于新增证据层均明确不支持，没有比较这些层的工具成绩。
- [独立判据](oracle.json) 只在引擎输出写入后用于评分。评分还会核对 [指定实例的物理路径](evidence/proof.json)、同伴功能和各次响应。离线包能复核摘要、决策及已保存路径的连贯性，无法从小文件重建堆或证明采集者的真实性。
