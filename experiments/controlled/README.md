# 受控的 Memory Lab 实验

[版本化配置](manifest.json) · [验收矩阵](REPORT.md) · [独立判据](oracle.json) · [机器结果](evidence/score.json)

用 Node.js 24.22.3、pnpm 11.25.0 和根目录锁文件。在仓库根目录先执行一次 `pnpm install --frozen-lockfile --ignore-scripts`，包含 Meta MemLab 2.0.6。运行时无须浏览器、外部服务或模型。主实验只有一条命令。

```sh
node src/cli.mjs experiment run --manifest experiments/controlled/manifest.json
```

输出为 JSON，`directory` 指向新建的 `runs/controlled-*`。一键运行完成后只保留小型机器报告、校验值与独立测量，不保留大堆。复核仓库已有记录和运行额外的临时集成检查可分别执行

```sh
node src/cli.mjs experiment verify --run experiments/controlled/evidence
node experiments/controlled/check.mjs
```

第二条会在临时目录真实采集、改动一个字节验证拒绝、还原、执行三堆分析、评分和核对，并分别验证选择第一次 final 和共享附加包的能力边界。完成后会清除临时文件。不会启动浏览器。

## 控制变量

- [协议](../../src/experiment/protocol.mjs) 严格验证版本 1.0.0，拒绝未知字段。先用 `node src/cli.mjs experiment validate --manifest experiments/controlled/manifest.json` 查看展开后的任务。每个重复从全新 V8 isolate 启动。兄弟组只能从基准修改单一白名单字段。当前允许修改构建版本或输入种类。调整整个实验的规模、并发、轮数、重复、种子和采样时序时，编辑 manifest 副本并重新采集。
- [本地调用驱动](../../src/experiment/node-capture.mjs) 用固定的 32 位随机序列生成请求，每轮按并发数分波。所有组共用 [业务代码](render.mjs)，每个进程只导入自己的 [r1](r1.mjs) 或 [r2](r2.mjs)。`export` 分支把渲染对象加入集合，`preview` 走普通路径。调用完成才观察返回状态，清空整个服务在最后一次复查之后。每轮核对真实并发峰值、完成数、在途数、请求哈希和响应哈希。修改版本不应改变业务输出。两个输入的业务返回也应相同。
- `baseline` 在预热后，`target` 在第一波仍在途时，`final` 在第一次完整返回后，`back` 在后续逐次返回后，`followup` 在最后一次返回后的单独等待与 GC 后。每阶段先等待指定毫秒数，再逐次跨事件循环调用 GC。记录计划、实际经过时间、GC 调用次数、轮号、文件字节数和 SHA-256。无法从这些信息推出实际 GC 行为完全一致。
- `series` 保存全部检查点。`triplet` 仍执行同样的业务和等待步骤，只落盘声明的三点。原生 `candidates` 需要至少三次完整返回，映射 `final` 到第 1 个 back，不读 target。它的证据类型为 `returns`，永不与三堆直接比较。原三堆适配器只接受 followup。若改选 final，Meta 可以执行，适配器明确返回 unsupported。
- `comparison.evidence = off` 为实测路径。未提供人工生命周期、标签或静态提示。预留的 `shared` 只构建同一份带摘要的运行观测包，两端都不支持共同消费该包，故明确返回 unsupported，不回退单边增强。采集报告中的运行观测、原始堆、静态输出和评分答案各自独立。原始堆天然可见执行分支、类名与运行时代码。此处是本地进程间的输入约束，没有对不受信任的程序做文件系统隔离。

## 分阶段调试

需要本地保留堆时用以下 Bash 命令。仅 `capture` 保留原始堆和引擎工作目录，使用者应在验收后自行管理这类显式保留的数据。不要上传业务堆。

```sh
set -eo pipefail
D=$(node src/cli.mjs experiment capture --manifest experiments/controlled/manifest.json | node -pe "JSON.parse(require('fs').readFileSync(0)).directory")
node src/cli.mjs experiment analyze --run "$D"
node src/cli.mjs experiment score --run "$D"
node src/cli.mjs experiment verify --run "$D"
```

1. [采集](../../src/experiment/capture.mjs) 固定清单、源码、选择的构建文件、依赖锁、工具与 Node/V8 版本、原始输入哈希和评分文件的摘要。工具子进程不会收到评分文件、答案标签、补丁或静态结果。
2. [工具适配器](../../src/experiment/tools.mjs) 每次运行前后复查所有快照。Meta 通过现有 `analyze --final-phase` 调用离线 API，复用 `resolveCaptureInputs` 和 `buildHandoff` 校验附加报告。Memory Lab 复用既有 [三堆筛选](../triplet/screen.mjs) 和 [原生 candidates](../../src/candidates.mjs)。后者新增可选 SHA-256 绑定，指定时所有点均须绑定。两套三堆记录必须具有相同采集 ID、阶段、轮号、字节数、摘要和证据。任何一项不等均拒绝。
3. [评分](../../src/experiment/score.mjs) 在分析结束后才读取答案内容。由另一条路径检查已声明对象的集合成员关系，独立于两工具的排序。未知、未支持、失败和未测分别保留，缺失测量为 null。工具空候选为 abstain，允许报告实测输出数 0。截断为 incomplete。采集或工具错误为 failed。总状态 completed 只表示基础设施和夹具验收成功。
4. 离线 `verify` 复核记录摘要、控制变量、机器输出和评分推导，不会重新分析已移除的堆。摘要用于发现意外改动，不能防伪或证明采集方诚实。已有阶段文件不覆盖，需重做时新建一轮。

`capture.json` 为配置与采集记录，`analysis.json` 为每次调用的版本、命令、时长、返回码、所选哈希和输出摘要，`reports.json.gz` 保存按采集 ID 和工具名索引的机器结果。目录前缀规整为 `$RUN`、`$REPO`。`score.json` 是判据、集合成员 ID 和测量矩阵。读取第一组 Memory Lab 三堆报告可用

```sh
node -e "const fs=require('node:fs'),z=require('node:zlib'),p='./experiments/controlled/evidence/';const id=require(p+'capture.json').trials[0].report.runId;console.log(JSON.parse(z.gunzipSync(fs.readFileSync(p+'reports.json.gz')))[id+'/memory'])"
```

## 扩展边界

新增驱动时实现 `drivers` 的 collect 接口和对应的协议校验、功能断言与独立测量。调用适配器可替换为本地 SSR 或云函数处理器，控制并发的门闩由驱动提供。工具通过 `tools` 注册参数、输入类型、能力判定、机器结果和摘要复核。增加证据模式需要两端可审计的输入支持。所有入口均为代码白名单，不从 manifest 执行任意命令。

[SPA 契约](../../src/experiment/spa-aba.mjs) 接收调用方提供的 page、scenario 和 checkpoint 函数，复用现有 `setup/action/back/assertBaseline/followup` 与 `assertSameState`。目前仅以假页面校验 ABA 循环和状态漂移。指定 `spa-aba` 驱动的云端采集直接返回 unsupported。浏览器版本、页面观测、真实保留、浏览器限定的 repair-check 另待本地验证。

## 独立的运行前提示

```sh
node src/cli.mjs experiment static --source experiments/controlled/ownership.ts
```

[静态原型](../../src/experiment/static.mjs) 只用 TypeScript 的 AST 与局部符号身份，不执行目标代码，也不解析导入。只覆盖命名接收者上的 subscribe 和直接局部 const 绑定。未引用的句柄标为 suspect。紧邻的同一符号 unsubscribe 或紧邻 try 的 finally 首条无条件注销标为 paired。返回给调用者、条件释放、别名、传递和闭包等情况保持 unknown。配对只代表可见的调用尝试，不保证成功执行、资源归属或泄漏。静态文件没有传给诊断或排名器。
