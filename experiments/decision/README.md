# Memory Lab 投入决策实验

[本轮结果](REPORT.md) · [冻结协议](PLAN.md) · [版本化清单](manifest.json) · [操作与对照](cases.json) · [公开来源与评分依据](evaluator/key.json)

**八个公开选题，三个已做过 Node/jsdom 校准，五个待复现，零个独立浏览器保留案例。** 当前可运行的是一次真实软件包的校准和旧记录复核。严格的引擎决策还需要独立保留集和真实界面采集。

## 从仓库根目录运行

使用 Node 24.22.3 和 pnpm 11.25.0，根目录及 experiments/collaboration 的锁定依赖须可用。若尚未安装，运行 `pnpm install --frozen-lockfile --ignore-scripts` 和 `pnpm --dir experiments/collaboration install --frozen-lockfile --ignore-scripts`。运行本身只使用本机资源。

```sh
node src/cli.mjs experiment run --manifest experiments/decision/manifest.json
```

这条命令重采 P02 两个版本，分别运行带记录和不带记录的行为检查。每个版本只采一组六个真实检查点。执行离线分析后封存精简的候选和路径，最后独立核对标签和正常行为。在 `runs/decision-*/` 留下小型证据，成功或异常退出都会在 finally 中清理本次临时目录。先前实验目录不会被修改。每个子进程串行运行，Meta 两个模式各自按完整输入计算总预算。可指定 `--output <新记录的父目录>`。

只复核已保存的证据时，无需采集或调用引擎。

```sh
node src/cli.mjs experiment validate --manifest experiments/decision/manifest.json
node src/cli.mjs experiment verify --run experiments/decision/evidence
node --test test/decision.test.mjs
```

`validate` 验证冻结文本、样本分组、来源和版本。新版实验需要另立版本和摘要，不覆盖本次冻结记录。`verify` 复算候选顺序和评分，检查摘要、命令输入批次、阶段、调用预算声明和源文件绑定。它不能从精简记录重新构造完整堆，也不能独立证明记录来源没有被篡改。运行时实际证据见 [decision.json](evidence/decision.json)、[压缩后的候选与命令](evidence/predictions.json.gz)、[仅供评分的观测](evidence/labels.json) 和 [评分矩阵](evidence/review.json)。候选文件保存每次调用的实际输出字节数和摘要、调用耗时、预算内显示的对象 ID 和边名称散列。丢弃原始堆、stdout 内容和可能包含宿主路径的完整输出。

### 历史核对

```sh
node experiments/decision/audit.mjs
node experiments/triplet/verify.mjs
node experiments/collaboration/verify.mjs
node --input-type=module -e "import {archived} from './experiments/decision/evaluator/archive.mjs'; console.log(JSON.stringify(archived()))"
```

第一条只搜索当前机器上与原封存标签匹配的两批输入。换机器缺少 runs/ 时会报告 missing。其余三条可以直接从 Git 中的摘要和旧机器输出复核，末条对已显示的端点按新口径重排，不运行工具。此回顾不能重建盲测。

## 比较界面

- A 用 Meta MemLab 2.0.6 的 [离线 find-leaks 命令](https://meta.github.io/memlab/docs/installation/)。默认模式与 `--trace-all-objects=selected-js-objects` 分开，禁用自定义泄漏筛选。该版本还识别 `--trace-all-objects=default`，本轮未跑。旧的[手配过滤](../triplet/REPORT.md)单列。
- B 复用 [Memory Lab 原生 candidates](../../src/candidates.mjs)。X 使用[三堆筛选](../triplet/screen.mjs)作为诊断旁证，不能替代 B。
- C 和 D 分别给 B 和 A 同等的独立 memsafe 证据。仅定义[接口](memsafe.schema.json)。未来需从轻量项目符号索引出发，按需追踪有限的跨模块别名、闭包、字段写入和调用路径。生命周期约束必须来自可核对的运行记录或明确资源协议。无法解释的路径输出 unknown。未提供生产器，未调用旧静态规则、所有权清单或任何模型。D 也没有声称 Meta 原生支持该格式。
- [分析适配器](engines.mjs)为每次调用创建独立工作目录，只传规定的堆及工具必需的序列描述。子进程看不到外置标签文件的路径。记录器和应用本身可能在堆里留下线索，旧样例的构建标签也可能可见。这里按输入参数和文件投影隔离，没有建立针对恶意进程的文件系统隔离。独立保留测评需要另一个干净工作区和独立保管人。
- 挂载组三堆使用基线、第三次挂载中、末次复查。返回组使用基线、三次关闭后、末次复查。A 在返回组用三个单独的基线/第 i 次关闭后/末次复查调用。B 读取五点，在第三次关闭时查路径，在末次复查核对身份。两边消费的不同堆集合相同，处理方式、读入次数和路径时点不同。严禁将两种口径合并。

## 浏览器与独立保留集

[界面验收检查](browser-intake.mjs)只审阅未来采集器的动作日志。合成日志测试了异步等待、超时、状态还原、真实输入字段、同一渲染进程、同伴活动、探针一致性、哈希去重和回环请求限制。即使日志检查成功，也只标记待独立复核。它不会打开页面、建立网络边界或证明日志可信。原有 [ABA 契约](../../src/experiment/spa-aba.mjs)只在第一轮取 target，本实验挂载目标在第三轮。未来采集须明确配置目标轮次，不能直接重命名旧阶段。

保留集在独立空间登记来源、分组和答案。禁止从本次已读 PR 中抽取盲题。收齐保留集后，先冻结清单与代码，交给分析方逐个匿名输入，签封预测后再由评分方核对责任边和实际单边干预。按 [PLAN.md](PLAN.md) 的门槛决定继续投入引擎、只保留独立证据层或暂不投入。
