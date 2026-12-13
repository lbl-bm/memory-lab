# 受控实验基础设施验收

**通过本地合成夹具的采集、两工具调用与独立核对。** 六个隔离进程中，只有特殊输入配合 r1 会在请求完成后保留对象。两次重复的测量序列相同。没有启动浏览器，没有验证真实前端、SSR 框架或线上云函数，未给工具做胜负判断。

[复跑说明](README.md) · [固定变量](manifest.json) · [采集与源码摘要](evidence/capture.json) · [逐工具调用与输入哈希](evidence/analysis.json) · [机器报告](evidence/reports.json.gz) · [独立评分](evidence/score.json) · [故障检查](evidence/smoke.json)

```sh
node src/cli.mjs experiment run --manifest experiments/controlled/manifest.json
```

## 输入、构建和计量

本轮在专用云环境内用 Node 24.22.3、V8 13.6.233.17-node.63、Linux x64 和 UTC。工具版本为 Meta MemLab 2.0.6、Memory Lab 0.1.0。TypeScript 6.0.3 仅用于静态原型。依赖由根目录 package.json 和 pnpm-lock.yaml 固定。两份文件、实验夹具、分别加载的 r1/r2 和分析源码的 SHA-256 均保存在采集记录。生效模型、思考深度和服务档位没有独立可见的运行时证明。未使用模型 API。

基准为 render 1.0.0 的 r1 版本和 export 样本。第一个兄弟组只切换清理模块，第二个只切换输入。种子 217，每项长度 64，预热 1 轮普通调用，每轮 6 次调用，并发 2，正式运行 3 轮。每个设置做 2 次重复，共 108 次正式调用，另有 36 次预热。每个检查点等待 10 毫秒后调用两次 GC，末次复查等待 30 毫秒并调用三次。36 份真实 V8 堆共 225,415,182 字节，完成评分后已从新运行目录清除。未清除先前实验的文件。

评分器只在工具输出固定后使用 [独立答案](oracle.json)，从每份堆读取 `Dispatcher.pending → Set → 内部表 → RenderFrame` 的具体成员 ID。它验证已知集合内的成员数量。仍在途的普通调用也会分配渲染对象，这些对象不属于该集合。计数含义限于这一条关系，不代表进程总内存或全部强引用。原始字节、声明的预期和工具输出各自独立，工具不接收判据或目标 ID。

| 单一改动 | 预热后 | 首波在途 | 第一次返回 final | 第二次返回 | 第三次返回 | 末次复查 followup |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 基准 r1，export | 0 | 2 | 6 | 12 | 18 | 18 |
| 仅换 r2，export | 0 | 2 | 0 | 0 | 0 | 0 |
| 仅换输入，r1，preview | 0 | 0 | 0 | 0 | 0 | 0 |

各列是两次重复各自的值。版本切换的请求摘要逐轮一致。所有组响应摘要一致、真实并发峰值为 2，返回时在途数为 0。操作完成后先独立复查，再 teardown。未使用统一清空来制造修复版的零残留。

## 哪些工具确实运行了

同一采集 ID 内的 Meta 和三堆适配器均读取 baseline、target、followup，输入逐项匹配。final 只代表第一次返回。原生 candidates 单独读取 baseline、final、back 2、back 3、followup。它不读取 target，因此没有混入三堆对照。

| 入口 | 实际机器结果 | 可得结论 |
| --- | --- | --- |
| Meta 离线 `analyze --final-phase followup` | 6 次退出 0，API 返回空簇，handoff 绑定均通过 | 6 次 abstain，未测身份覆盖为 null |
| Memory Lab 既有 `experiments/triplet/screen.mjs` | 6 次退出 0。基准各显示 3 组，两种对照各显示 1 组 | 基准首波两个受测身份均出现在样本中。对照仍有通用 Object 组 |
| Memory Lab 原生 `candidates --series` | 6 次退出 2，均为 incomplete。基准各省略 30 个实例，对照各省略 9 个 | 选样发生截断。基准最后返回点各显示 8 个命中身份。此臂多读了返回点 |

以上展示的是不同输出单位。空簇、通用候选、已显示实例以及真实责任边不能互换。这批数据只验收可重复采集与公平输入，不评价准确率、因果修复能力、性能或 Agent 成本。命令参数、逐次耗时、引擎原始状态、样本 ID 和完整输出可从机器报告追溯，绝对工作目录被替换为占位前缀。

## 反例与未测矩阵

| 项目 | 状态 | 如何核验 |
| --- | --- | --- |
| 只有三份原始堆 | 已真实复跑 | 分阶段 capture、analyze、score、verify 均完成。两工具三堆输入相同，原生多返回入口未启动，返回 unsupported，计数为 null |
| 篡改一个字节 | 已真实拦截 | 临时 target 堆大小不变、摘要改变。分析前拒绝，恢复后通过 |
| 明确指定第一次 final | 已真实复跑 | Meta 读取第 1 轮 final，三堆适配器返回 unsupported。没有换成末次 followup 拼凑比较 |
| final 冒充 followup、阶段遗漏、重复堆、并发/GC 漂移、错误证据、跨组输入 | 已有拒绝测试 | 对实际保存记录分别制造错配，见 [回归测试](../../test/controlled-experiment.test.mjs) |
| 早期联调失败 | 已修复 | 无额外证据时，原生 candidates 过去未返回 SHA-256。增加可选全序列绑定及逐次读取校验，原有未绑定调用路径保留 |
| 人工生命周期与运行观测附加包 | 已验证拒绝，未共同接入 | 主实验 evidence 为 off。另一次运行生成同摘要的 shared 观察包。当前三个适配器均在调用前返回 unsupported，未把缺测记为 0 |
| SPA 的 ABA | 仅契约测试 | 假页面覆盖预热、反复 action/back、返回状态比较和复查。云端驱动返回 unsupported，未启动真实界面或测试 CDP |
| SSR 或云函数 | 仅本地合成调用 | 无生产网络、HTTP 服务、容器回收、多实例调度或生产流量。当前结果不能外推到线上系统 |
| 既有 repair-check | 不适用 | 原工具要求浏览器、页面动作与随访诊断。未伪造浏览器字段，Node 使用单独的功能和成员关系判据 |

## 运行前静态小验证

使用 `node src/cli.mjs experiment static --source experiments/controlled/ownership.ts` 分析 [源码样本](ownership.ts)。[输出](evidence/static.json) 的 integrated 为 false，没有传给 Memory Lab 正式分析。示例只作语法和局部符号证据，没有执行源程序。

| 位置 | 状态 | 理由 |
| --- | --- | --- |
| 第 8、31 行 | suspect | 句柄未在局部使用。第二处注销指向内层同名变量 |
| 第 12 行 | paired | 第 13 行紧邻的 finally 首句尝试注销同一符号 |
| 第 16、19、23、27、35 行 | unknown | 交还调用者、跨作用域持有、条件分支、闭包和别名均需外部语义 |

本原型只提示本地清理义务，无法证明订阅长期存活、注销成功或跨组件所有权合法。它不实现 Rust 借用检查，也不判定泄漏。

## 仓库验证

`pnpm run check`、`pnpm test` 通过，283 项测试无失败、无跳过。主实验从统一 CLI 执行并完成离线复核。额外的 `node experiments/controlled/check.mjs` 通过，独立静态结果再次执行后完全一致。原实验分支保留在 `a0bb0db`，本轮代码位于本地 `experiment/controlled-harness`。
