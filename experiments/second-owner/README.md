# 本地已清理，谁还在持有面板？

**本次仅在合成 Node 场景证实了一条独立保留边。** 旧的[资源测试](../../test/resource-heap.test.mjs)使用构造的堆，[单边查询](../../test/ownership-cut.test.mjs)模拟断边。[协作实验](../ablation/REPORT.md)发现了竞争路径，但未单独解除它。[请求对照](../controls/REPORT.md)的漏例没有注销本地订阅。因此只补下面一组活体干预。

在仓库根目录运行，已测 Node 24.22.3、TypeScript 6.0.3。

```sh
node --test test/second-owner.test.mjs
```

要分别查看原有规则、可选提示和实际数据，可执行

```sh
node src/cli.mjs experiment static --source experiments/second-owner/panel.ts
node src/cli.mjs experiment static --source experiments/second-owner/panel.ts --registry pendingExports
node --expose-gc experiments/second-owner/run.mjs
```

## 同一段清理，三种导出策略

[ExportPanel.showAndClose](panel.ts#L13) 第 14 行订阅，实际响应一次，第 19 行在 finally 中注销。[驱动](run.mjs#L20)确认三组各清理一次，精确删除原函数，集合里只剩 B。关闭后和末次复查时原回调的弱引用均已清空。另一条边来自第 17 行 `pendingExports.set('A', this)`。约定导出返回页面内容时该任务结束。面板关闭与任务结束可以错开。

[保存的实测](results.json)中，1 表示该面板仍在。每次采样前跨三个事件循环轮次各 GC 一次，先采堆后解引用。中间只等待同样的三轮 GC 并检查弱引用。每组均在同一会话中用新的面板，按时组在首次采样前就已删除 A，末次仅复查。

| 导出策略 | 关闭时导出结果 | 关闭后 | 仅等待 | 完成并释放后 | B 的两次响应 |
| --- | --- | ---: | ---: | ---: | --- |
| 完成但漏删 A | page-1 | 1 | 1 | 0 | B-2 → B-3 |
| 完成即删 A | page-1 | 0 | 0 | 0 | B-5 → B-6 |
| 合法延期 | 未完成 | 1 | 1 | 0 | B-8 → B-9 |

第一组的实测路径为 `Map 70697 → table 120495 → 槽 9 → ExportPanel 106973`。登记表按 A 取出的值与目标弱引用严格相等。[完成路径](run.mjs#L93)在过期组遗漏第 97 行的即时释放。补做[只删除 A](run.mjs#L87)后，弱引用和堆中该类实例同时归零。延期组仍须用同一实例生成 page-1，过早删除会破坏导出。三组均逐次验证 B 收到新事件且登记项身份不变。六份堆只在内存中解析，保留哈希和路径，复跑时 ID 和哈希会变。

## 提示能说明什么

默认规则在三组都给出 `paired`。显式指定长寿命登记表才增加 [registryHint](../../src/experiment/registry.mjs)，三组均指向 17:7，期限未知，泄漏结论为 null。它只接受单个 TS 文件内导出的 const Map、唯一一次在实例方法直接 try 块中以字符串键写入 this，假定标准 Map 语义。别名、动态键、同名遮蔽、多处使用等返回 unknown。提示不推断调用方的完成时机，不能自行决定何时删除。仅实测第一组越过了导出期限。未接入正式诊断，未验证真实站点、异步调度平台或工具间优劣。
