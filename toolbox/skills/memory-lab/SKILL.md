---
name: memory-lab
description: 用本地 Memory Lab 核验复杂前端应用中的 JS 实例在关闭后是否回收，追查谁还在持有、证据指向哪段源码，并检查修复后的正常行为。用于可在本机复现的浏览器内存问题或工具箱版本回归。
---

在 Memory Lab 仓库根目录运行 `node toolbox/cli.mjs --help`。读取标准输出的 JSON。若宿主只提供 MCP，先查 `memory_lab_info` 与可调用工具。只运行本地可信的场景模块。不要外传快照或未经脱敏的会话。

## 诊断一个操作

1. 写清关闭的动作、允许保留的缓存、需要继续工作的同伴和回到基线的断言。参照 [项目与场景约定](../../README.md) 和 [小样](../../sample/scenario.mjs)。先用 `inspect --config <file> --mode baseline` 复现。断言失败时报告哪一步失败。
2. 默认用 `inspect --config <file> --mode heap` 查持有者。核对 `session.json` 中每一代 `facts` 的 `slot`，用它索引本会话的 `heap.paths`。区分默认报告显示、指定对象查询和 DOM 线索。未声明对象时，明确说明缺少实例身份。
3. 缺登记、写入或回调证据时，用相同场景加 `--mode combined`。已有稳定回归可只用 `--mode probe`。核对开关前后的业务状态、存活和同伴。检查 `probe.rank.outcomes`、`probe.top`、源码摘要和同一实例的持有记录。只把函数定义、订阅日志、同一行号或 MemSafe 静态线索当作待查项。禁止用跨会话对象 ID 拼接因果关系。
4. 修复后复用原动作和采集模式，运行 `compare --before <dir> --after <dir>`。记录回收、同伴、重新打开、可复查的引用边和写入点。缺身份、存在弱边或业务行为不同就保留不确定性。`verified-for-declared-lifetime` 仅覆盖已声明的对象和断言。

## 评测工具箱

按 [版本评测](../../../benchmarks/frontend-v1/README.md) 执行 `build` 和 `verify --batch <dir>`。新下载仅由明确的 `prepare` 发起。已知校准与留出成绩分开。报告工具版本、题集摘要、未完成项与时间成本。
