# H02 · CodeMirror 5 快速预览

**已复现，修复后释放，定位 0/3。** 三份旧版预测的 `top` 都是空数组。真实编辑器残留可重复，但没有一条预测能把责任引用和写入位置与已关闭对象对上。因此未达到至少 2/3 的要求。未把源码分析填入预测，未按答案改参数、补测或换题。

## 选择与隔离

2026-12-16 的时间均为 UTC。13:05:08 冻结探针 `454142f`。独立出题人在 13:07:50 选定一题，13:09:33 封存[评分材料](key.json)。[选择记录](selection.json)先于独立定位会话提交。公开题源为 [CodeMirror 5 #6410](https://github.com/codemirror/codemirror5/issues/6410)。两版均显示 5.57.0，使用 Git 树和首父关系区分版本。每版核对 69 个文件。

独立定位会话使用不继承对话的上下文和单独的临时目录。数据包只有旧版运行源码、样式、许可证、[中立动作](reproduce.md)、公开接入方法、[运行协议](PROCEDURE.md)和冻结工具。无 Git 历史、补丁、目标类名提示或评分答案。隔离依靠目录和上下文，没有设置系统级访问控制。定位方自行选择观察对象。每代声明一个编辑器和一个文档，另包括常驻、暖机两组，总计 10 个弱身份。

第一次无观察的界面预检无法读取临时 Chrome 启动参数。预检加入 `--enable-automation` 后通过。两次预检都保留在本机。13:17:15 [脚本与计划](action.json)封存，13:17:27 开始正式测量，13:17:57 完成旧版验证。旧版清单 SHA-256 以 `0962d6b6` 开头。13:18:47 开始修复版对照。两版使用相同的[脚本](run.mjs)、页面、文本、操作、时间和采集上限，未改变任一上游文件。正式测量未重试。

## 结果

每侧先关探针 3 次，再开探针 3 次。每次独立启动沙箱 Chrome，一轮暖机、三轮正式预览，最后一轮关闭至终点复查约 2 秒，期间共 4 次强制 GC。每一轮都由真实点击在同一同步处理函数里打开临时草稿、读值、关闭并显示字数。常驻文档一直打开。运行的是本地双文档宿主接入上游编辑器。

| 版本 | 每次收尾的正式编辑器 / 文档 | 关探针中位数 | 开探针中位数 | 差值 |
| --- | --- | ---: | ---: | ---: |
| [旧版 147a2f9](https://github.com/codemirror/codemirror5/tree/147a2f916c9c40902ab126fff284e0f87f4258e1) | 3 / 3 | 5003 ms | 5035 ms | +32 ms |
| [修复版 2250b4a](https://github.com/codemirror/codemirror5/commit/2250b4a848974c3b2b0a9b1aec1ed8dea83d6d9d) | 0 / 0 | 4978 ms | 5054 ms | +76 ms |

12 个独立配置均已删除。每次通过 13 项行为检查，包括常驻文档继续输入、字数、关闭状态、草稿正常打开和编辑、两次保存、重开读回及文档互不覆盖。常驻编辑器和文档均存活，无同伴误报。正常重开在终点读取后进行。会话用时不含打包和离线核验。释放来自独立弱引用，探针自身没有查实这道题的清理行为。

## 为什么弃判

下面是揭晓后对原始记录和构建包的核对。它不计入定位分。

- 旧版三个会话中，原生资源池的 144 个槽分别由启动、暖机和第一轮占用 53、47、44 个。三轮正式操作各收到 1 次 `setInterval`，只有第一轮的登记进入了资源池。投影只输出统计，三轮均无这类可供核验的回调明细。无法判断后两次丢弃对应哪个实例。
- 旧版的[周期性回调](https://github.com/codemirror/codemirror5/blob/147a2f916c9c40902ab126fff284e0f87f4258e1/src/display/selection.js#L154-L155)捕获局部变量 `display`。冻结写入观察器没有为这条语句生成登记位置。另一条[输入轮询路径](https://github.com/codemirror/codemirror5/blob/147a2f916c9c40902ab126fff284e0f87f4258e1/src/input/TextareaInput.js#L198-L200)调用的 `set` 是调度方法。它通过[普通字段和超时任务](https://github.com/codemirror/codemirror5/blob/147a2f916c9c40902ab126fff284e0f87f4258e1/src/util/misc.js#L47-L51)保存回调。构建包内该调用有位置编号，但冻结观察器无法按真实 Map 成员关系核验。三个会话均有 0 条受保护写入，0 个已验证来源。
- [延迟聚焦](https://github.com/codemirror/codemirror5/blob/147a2f916c9c40902ab126fff284e0f87f4258e1/src/edit/CodeMirror.js#L78-L79)和[状态写入](https://github.com/codemirror/codemirror5/blob/147a2f916c9c40902ab126fff284e0f87f4258e1/src/display/focus.js#L18-L35)是出题方提供的因果线索。定时器登记计数、对象仍然存活、代码说明三者不能共同替代运行时的回调身份核验。未证实丢掉的恰为关键回调，未另跑加额诊断。

## 复核原始成绩

在本机仓库根目录执行以下命令。它重验原始清单、Git 树、动作、12 个独立会话、投影和三份空预测，不重新打开浏览器。

```powershell
node.exe .\experiments\callback-identity\transfer\review.mjs
```

[脱敏摘要](result.json)列出完整提交、逐次用时、计数和清单哈希。原始回执保存在 `runs/setter-9d2d6efd2e8a44f19a2819921e8bb478`。其中 `before/evidence` 和 `driver/evidence` 分别是旧版与修复版。每侧 `on-1.json` 至 `on-3.json` 内的 `prediction` 是原始提名。目录里的上游代码、打包文件和完整日志不进入 Git。

如需后续已知回归，可在新目录中使用 `APP_ROOT` 指向同一结构的应用目录。工作目录需要 [tools.json](tools.json) 中哈希相同的 12 份文件、冻结脚本、操作说明、协议、工具清单和按锁离线安装的生产依赖。先执行 `node run.mjs freeze`，再依次执行 `node run.mjs measure` 与 `node run.mjs verify`。这个历史留出成绩保持不变。
