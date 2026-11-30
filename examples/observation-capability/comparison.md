# Memory Lab R15 观测能力验收

默认基线为 R4。只有在全新受控页面中，能独立核对具体接收者登记的配对输入可使用 R14 归因。两次最终采集各有 15 组。历史原字节每批 21 组另计。每个正目标进入分母，未命中贡献零。

## 命中和审查

| 批 | 样本 | 方法 | 入选正例 / 全部 | Hit@3 | Hit@10 | 保守 MRR | Top3/10 非目标 | 原始 / 需审查 | 未决配对 / 可配对 |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| a | historical | r4 | 3/16 | 0/16 | 0/16 | 0.0000 | 0/0 | — | — |
| a | historical | r14 | 9/16 | 9/16 | 9/16 | 0.5625 | 0/0 | 52 / 37 | 1/21 |
| a | historical | r15 | 3/16 | 0/16 | 0/16 | 0.0000 | 0/0 | 21 / 21 | 21/21 |
| a | recapturedRegression | r4 | 2/9 | 0/9 | 0/9 | 0.0000 | 0/0 | — | — |
| a | recapturedRegression | r14 | 9/9 | 9/9 | 9/9 | 1.0000 | 0/0 | 27 / 18 | 0/9 |
| a | recapturedRegression | r15 | 9/9 | 9/9 | 9/9 | 1.0000 | 0/0 | 27 / 18 | 0/9 |
| a | new | r4 | 0/4 | 0/4 | 0/4 | 0.0000 | 0/0 | — | — |
| a | new | r14 | 1/4 | 1/4 | 1/4 | 0.2500 | 0/0 | 7 / 6 | 4/6 |
| a | new | r15 | 1/4 | 1/4 | 1/4 | 0.2500 | 0/0 | 7 / 6 | 4/6 |
| a | fresh | r4 | 2/13 | 0/13 | 0/13 | 0.0000 | 0/0 | — | — |
| a | fresh | r14 | 10/13 | 10/13 | 10/13 | 0.7692 | 0/0 | 34 / 24 | 4/15 |
| a | fresh | r15 | 10/13 | 10/13 | 10/13 | 0.7692 | 0/0 | 34 / 24 | 4/15 |
| b | historical | r4 | 3/16 | 0/16 | 0/16 | 0.0000 | 0/0 | — | — |
| b | historical | r14 | 9/16 | 9/16 | 9/16 | 0.5625 | 0/0 | 52 / 37 | 1/21 |
| b | historical | r15 | 3/16 | 0/16 | 0/16 | 0.0000 | 0/0 | 21 / 21 | 21/21 |
| b | recapturedRegression | r4 | 2/9 | 0/9 | 0/9 | 0.0000 | 0/0 | — | — |
| b | recapturedRegression | r14 | 9/9 | 9/9 | 9/9 | 1.0000 | 0/0 | 27 / 18 | 0/9 |
| b | recapturedRegression | r15 | 9/9 | 9/9 | 9/9 | 1.0000 | 0/0 | 27 / 18 | 0/9 |
| b | new | r4 | 0/4 | 0/4 | 0/4 | 0.0000 | 0/0 | — | — |
| b | new | r14 | 1/4 | 1/4 | 1/4 | 0.2500 | 0/0 | 7 / 6 | 4/6 |
| b | new | r15 | 1/4 | 1/4 | 1/4 | 0.2500 | 0/0 | 7 / 6 | 4/6 |
| b | fresh | r4 | 2/13 | 0/13 | 0/13 | 0.0000 | 0/0 | — | — |
| b | fresh | r14 | 10/13 | 10/13 | 10/13 | 0.7692 | 0/0 | 34 / 24 | 4/15 |
| b | fresh | r15 | 10/13 | 10/13 | 10/13 | 0.7692 | 0/0 | 34 / 24 | 4/15 |

## 同字节逐案

目标列仅含正例，以最坏并列位置计分。× 表示未命中，— 表示该案例无正目标。每条未决配对保留一个人工审查项。非目标 Top3/10 及收据级精确成本亦保存在 results.json。

| 批 | 样本 | 案例 | 正例数 | R4 | R14 | R15 | R15 原始 / 审查 | 原因 |
|---|---|---|---:|---|---|---|---:|---|
| a | old | S3 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| a | old | T1 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| a | old | C1 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| a | old | F1 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| a | old | F2 | 0 | — | — | — | 1/1 | listener-observation-capability-unavailable |
| a | old | F3 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| a | old | F4 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| a | old | F5 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| a | old | F6 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| a | old | M1 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| a | old | M2 | 0 | — | — | — | 1/1 | listener-observation-capability-unavailable |
| a | old | M3 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| a | old | N1 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| a | old | N2 | 0 | — | — | — | 1/1 | listener-observation-capability-unavailable |
| a | old | N3 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| a | old | N4 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| a | old | N5 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| a | old | N6 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| a | old | N7 | 0 | — | — | — | 1/1 | listener-observation-capability-unavailable |
| a | old | N8 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| a | old | N9 | 0 | — | — | — | 1/1 | listener-observation-capability-unavailable |
| a | fresh | S3 | 1 | × | 1 | 1 | 3/2 | compared |
| a | fresh | T1 | 1 | × | 1 | 1 | 2/2 | compared |
| a | fresh | F1 | 1 | × | 1 | 1 | 2/2 | compared |
| a | fresh | M1 | 1 | × | 1 | 1 | 2/2 | compared |
| a | fresh | F3 | 1 | × | 1 | 1 | 4/2 | compared |
| a | fresh | M3 | 1 | × | 1 | 1 | 4/2 | compared |
| a | fresh | N1 | 1 | × | 1 | 1 | 2/2 | compared |
| a | fresh | N3 | 1 | × | 1 | 1 | 4/2 | compared |
| a | fresh | N4 | 1 | × | 1 | 1 | 4/2 | compared |
| a | fresh | Q1 | 1 | × | 1 | 1 | 2/2 | compared |
| a | fresh | Q2 | 0 | — | — | — | 1/0 | compared |
| a | fresh | Q3 | 1 | × | × | × | 1/1 | object-registration-may-run-accessors |
| a | fresh | Q4 | 0 | — | — | — | 1/1 | object-registration-may-run-accessors |
| a | fresh | Q5 | 1 | × | × | × | 1/1 | object-registration-may-run-accessors |
| a | fresh | Q6 | 1 | × | × | × | 1/1 | unreviewed-writer-scope |
| b | old | S3 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| b | old | T1 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| b | old | C1 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| b | old | F1 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| b | old | F2 | 0 | — | — | — | 1/1 | listener-observation-capability-unavailable |
| b | old | F3 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| b | old | F4 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| b | old | F5 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| b | old | F6 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| b | old | M1 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| b | old | M2 | 0 | — | — | — | 1/1 | listener-observation-capability-unavailable |
| b | old | M3 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| b | old | N1 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| b | old | N2 | 0 | — | — | — | 1/1 | listener-observation-capability-unavailable |
| b | old | N3 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| b | old | N4 | 1 | × | 1 | × | 1/1 | listener-observation-capability-unavailable |
| b | old | N5 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| b | old | N6 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| b | old | N7 | 0 | — | — | — | 1/1 | listener-observation-capability-unavailable |
| b | old | N8 | 1 | × | × | × | 1/1 | listener-observation-capability-unavailable |
| b | old | N9 | 0 | — | — | — | 1/1 | listener-observation-capability-unavailable |
| b | fresh | S3 | 1 | × | 1 | 1 | 3/2 | compared |
| b | fresh | T1 | 1 | × | 1 | 1 | 2/2 | compared |
| b | fresh | F1 | 1 | × | 1 | 1 | 2/2 | compared |
| b | fresh | M1 | 1 | × | 1 | 1 | 2/2 | compared |
| b | fresh | F3 | 1 | × | 1 | 1 | 4/2 | compared |
| b | fresh | M3 | 1 | × | 1 | 1 | 4/2 | compared |
| b | fresh | N1 | 1 | × | 1 | 1 | 2/2 | compared |
| b | fresh | N3 | 1 | × | 1 | 1 | 4/2 | compared |
| b | fresh | N4 | 1 | × | 1 | 1 | 4/2 | compared |
| b | fresh | Q1 | 1 | × | 1 | 1 | 2/2 | compared |
| b | fresh | Q2 | 0 | — | — | — | 1/0 | compared |
| b | fresh | Q3 | 1 | × | × | × | 1/1 | object-registration-may-run-accessors |
| b | fresh | Q4 | 0 | — | — | — | 1/1 | object-registration-may-run-accessors |
| b | fresh | Q5 | 1 | × | × | × | 1/1 | object-registration-may-run-accessors |
| b | fresh | Q6 | 1 | × | × | × | 1/1 | unreviewed-writer-scope |

## 实际采集成本

| 批 | 臂 | 数量 | 局部 CDP 调用 / 响应行 / 请求字节 / 响应字节 | 常规堆 CDP 调用 / 响应行 / 请求字节 / 响应字节 | 原生监听器查询 局部 / 常规 | 时长中位数 ms | Node 峰值 KiB | 最大 Chromium 单进程峰值 KiB |
|---|---|---:|---|---|---:|---:|---:|---:|
| a | usual | 15 | 3554 / 3332 / 586907 / 535213 | 5034 / 4812 / 658981 / 635762 | 470/470 | 3271 | 195740 | 173420 |
| a | reference | 15 | 3554 / 3252 / 586508 / 497616 | 0 / 0 / 0 / 0 | 470/0 | 1591 | 126460 | 134616 |
| a | usual-off | 2 | 0 / 0 / 0 / 0 | 372 / 372 / 38130 / 33443 | 0/0 | 3047.5 | 195652 | 171988 |
| a | reference-off | 2 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0/0 | 1576 | 124928 | 124608 |
| b | usual | 15 | 3554 / 3332 / 586885 / 534914 | 5034 / 4812 / 658871 / 635427 | 470/470 | 3315 | 215556 | 173416 |
| b | reference | 15 | 3554 / 3252 / 586606 / 497531 | 0 / 0 / 0 / 0 | 470/0 | 1644 | 127296 | 125692 |
| b | usual-off | 2 | 0 / 0 / 0 / 0 | 372 / 372 / 38276 / 33567 | 0/0 | 3428 | 195044 | 169596 |
| b | reference-off | 2 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0/0 | 1678 | 125912 | 124420 |

## 读数与范围

始终返回同一函数的对象，在两次查询后、点击前已有两次 getter 读取。关闭探针时，第一次读取来自真实点击。同节点普通函数在两种条件下均响应一次。永久不可调用对象和真实移除对照在两个查询中均只返回同节点函数，本机最终派发表现也相同。活跃登记在两种调试视图间消失后恢复的序列没有执行。

采集器限定全新单页面、固定脚本和惰性文档，阻止额外作者资源，在作者代码前安装弱键登记台账。台账同时覆盖 add/remove 和已审计的 onclick 写入。每次原生查询前按实际 DOM 句柄核对事件类型、捕获位与独立计数。对象登记、未支持选项或写入范围不明会使配对保持 unknown。相邻可观测作用域的查询仍计费。只有原字节的旧配对进入 R4 回退。

逐案 captureBudgetAudit 将提前回退前尚未计入排名器的参考臂成本补入审计，并将常规堆会话的全部命令和应答行纳入保守上界。默认普通堆产物字节、通知和墙钟独立报告。真实调用和响应指标覆盖受计量的两个采集 CDP 会话。Playwright 控制通道及协议帧开销未计入字节。采集墙钟包含启动和公开工作流。Chromium 内存列为各进程高水位的最大值。输入摘要、逐案 JSON 和命令可用于复核。

6 个选择控件工作流在首次评分前冻结。初次两批各有 3 个用例因关闭探针后缺少 #saved 堆 ID 而未完成，原始失败收据和已完成臂均保留。中间复核只补采缺失臂。首轮评分后增加了写入台账上限及计费，末次两批对已知样例重新独立采集，验证重复性。最终实现的全新外部留出仍待验证。

Chart.js、第三方页面、早于采集器的注册、交叉执行域及不受支持的写入来源不在能力证明范围。诊断仅描述受查作用域在检查点上的登记和强路径。未知项仍计入漏检与展开审查。
