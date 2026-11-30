# R15 配对监听器的可观测范围

在 Windows 本地执行，仓库根目录为 `memory-lab-observation-capability`。排名、候选入口及原有强边规则沿用 R14。R4 是单臂默认。以下说明适用于显式的 `--local-reference`。

## 哪些证据可以用于归因

采集器从新建的单文档页面开始，先查验可执行程序和文档的实际字节、只含基本类型的设置以及送达的页面资源。已审查代码的所有登记写入来自 `addEventListener`、`removeEventListener` 和已覆盖的 `onclick`。这些版本没有可调用代理、隐式属性监听器、其他执行域写入或检查点间并发的作者脚本。计数器在作者代码执行前安装，只保留接收者和函数的弱键。它独立核对重复登记、移除和公开属性处理程序。声明相同的选择器、类型或摘要本身不足以取得能力。

对每个 owner 的每次局部查询，以及常规堆快照前后，采集器先取得实际接收者句柄，用短期随机标记取回其独立登记清单，并核对 backendNodeId。只有受支持的完整作用域才查询原生列表。缺失记录、当前仍挂载的登记、参考臂作用域之外的持有者和未经独立核对的观察结果都保留不确定性。普通臂能核对本进程实际堆上的接收者路径；对照臂只在受查检查点提供局部成员证据。

同节点出现对象监听器后，该节点在本次采集内保持不可观测。即使随后移除该对象，也不能凭后续行数推断先前的缺席。可审查程序内遇到不支持的选项、继承选项、once、条件不明或过多登记时也会关闭作用域。每个 owner 最多 32 个登记，单页最多记录 256 个写入过的 owner、2,048 次作者登记写入，超过上限的第一个动作仅标记饱和，原生业务登记照常进行。目录读取、弱键计数和检查点成本单列。参考臂保存 0 份全堆。子候选与未决对照仍可在同一 Markdown 展开表中复核。

来源许可和能力收据由调用方出具。已签名的第三方审计、任意浏览器扩展、跨域页面、旧页面和任意应用都超出本轮验证。后台独立防篡改没有得到证明。普通输入的真假标签、评测对象 ID 和业务名称不进入排名特征。DOM 事件身份与 DevTools 所能列出的监听器是不同的接口契约。[DOM 事件标准](https://dom.spec.whatwg.org/#interface-eventtarget) · [CDP DOMDebugger](https://chromedevtools.github.io/devtools-protocol/tot/DOMDebugger/#method-getEventListeners)

## 核验已落盘的同字节结果

以下命令在工作树根目录运行。新的输出路径须为空或尚不存在。

```powershell
node examples/observation-capability/verify.mjs
node --test test/observation-capability.test.mjs test/local-release.test.mjs
node src/cli.mjs candidates --rank-retention --series runs/bounded-a/S3/usual/series.json --local-reference runs/bounded-a/S3/pair.json --output runs/recheck-s3
node src/cli.mjs candidates --rank-retention --series runs/bounded-a/Q3/usual/series.json --local-reference runs/bounded-a/Q3/pair.json --output runs/recheck-mixed
node src/cli.mjs candidates --rank-retention --series runs/bounded-a/Q6/usual/series.json --output runs/recheck-single
node examples/observation-capability/evaluate.mjs runs/bounded-a runs/replay-fresh-a a fresh
node examples/observation-capability/evaluate.mjs runs/bounded-b runs/replay-fresh-b b fresh
node examples/observation-capability/evaluate.mjs runs/bounded-a runs/replay-old-a a old
node examples/observation-capability/evaluate.mjs runs/bounded-b runs/replay-old-b b old
node examples/observation-capability/check.mjs runs/replay-checks runs/bounded-a
node examples/observation-capability/report.mjs runs/rebuilt-report
```

`evaluate.mjs` 对新输入实际运行固定版本的 R4、R14 和 R15。对于 R14 原字节，它读取已经验收的 R4、R14 输出，再实际运行 R15，并校验两份输入摘要。历史 288 个单臂窗口沿引 R14 的正式记录。当地两个旧版 CLI 归档位于相邻的 `memory-lab-action-attribution/configs/r14-engines`，核验脚本将每个归档文件同固定 Git blob 比对，允许 Windows 检出时的 CRLF 转换，另算实际执行归档整体 SHA-256。旧历史原始语料位于相邻两个原有实验目录。

## 独立复采与旁路校准

```powershell
node examples/observation-capability/calibrate.mjs runs/recheck-getter.json
node examples/observation-capability/inert.mjs runs/recheck-inert.json
node examples/observation-capability/options.mjs runs/recheck-options.json
node examples/observation-capability/limits.mjs runs/recheck-limits.json
node examples/observation-capability/capture.mjs runs/recollect-a a
node examples/observation-capability/capture.mjs runs/recollect-b b
node examples/observation-capability/evaluate.mjs runs/recollect-a runs/rescore-a a fresh
node examples/observation-capability/evaluate.mjs runs/recollect-b runs/rescore-b b fresh
```

每次复采都生成新会话、堆 ID 与文件摘要。候选上限为 16 族、64 个对象、每族 8 个，额外图工作上限为 200,000。原始堆、捕捉异常的完整日志、两臂 CLI 原始输出仅在本机忽略的 `runs` 中。版本库里的 JSON 保存摘要、阶段来源和可比较的逐案结果。
