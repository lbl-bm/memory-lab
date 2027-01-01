# 三、自然错误收集接入与验收

**工具箱 1.1 已默认记录经过绑定入口的检查和带改动的试跑。正式提交由宿主接口接收。** 验收结束时，自然来源的事件为 0 条。回放与测试使用独立目录。当前仓库没有可见所有外部 Agent 交付的宿主，所以不能声称已经覆盖每一次实际交付。

## 哪些动作会留下记录

| 动作 | 本机处理 | 统计边界 |
| --- | --- | --- |
| [CLI](../../toolbox/cli.mjs) 按项目 JSON 的 `"role": "after"` 运行 `inspect` | 投递本次检查回执，保留对外返回的检查正文摘要 | `bound-after / observation`。不会把文件名含 after 的项目自动当作已绑定 |
| [MCP](../../toolbox/mcp.mjs) 调用已绑定 `--after` 的 `memory_lab_inspect` | 复用同一入口。角色由操作员绑定，工具调用不能传文件路径或日志参数 | 观察。读取 `memory_lab_evidence`、`review`、`compare`、Git 提交均不产生新的修复样本 |
| [verify-repair](../../tools/verify-repair.mjs) 完成带 edits 的试跑 | 关联原版和补丁版检查。两次检查共用一项试跑成本。未取得补丁后回执时记录失败 | `repair-trial / trial`。试跑和正常退出均不能充当独立验收 |
| 可信本地宿主接受一份确定版本的修复 | [提交接口](../../toolbox/natural/client.mjs) 将不可变标识和已有证据引用放入有界队列，后台重新核对证据 | `host / fix`。只有自然来源的正式修复才进入自然修复统计 |

Agent 无须多发命令、填写原因、再开一轮或等待写盘。工具不会扫描对话、终端历史或目录来猜测何时发生了交付。没有对应回执时没有自动浏览器试跑。没有网络发送、额外模型调用、Git 钩子或常驻系统服务。

## 宿主接口

以下调用位于应用宿主已有的事件处理器中。参数来自宿主的不可变回执。一个宿主进程复用一个实例。不要把代码示例中的名称当成已经存在于外部客户端的事件。

```js
import {dailyJournal, id} from './toolbox/natural/client.mjs'

const journal = dailyJournal()

function accepted(item) {
  return journal.submit({
    projectId: item.project.id,
    ticketId: item.ticket,
    version: item.revision,
    patchHash: item.patchSha256,
    artifactRef: item.receiptSha256,
    inputHash: item.project.inputHash,
    scriptHash: item.project.scriptHash,
    scenarioHash: item.project.scenarioHash,
    contractHash: item.acceptanceScenarioSha256,
    previous: item.previousRef,
    evidence: item.existingSession, // {dir, sha}，sha 对应 session.json 原始字节
    basis: item.hasOnlyOriginal ? 'pre-capture' : undefined
  })
}

function existingReply(ref, reply) {
  const offer = journal.offer(ref)
  if (!offer) return
  reply.coverage = offer.message
  // 宿主成功返回该内容后，才记录 returned
  reply.onReturned(() => journal.deliver(ref, 'returned',
    offer.responseHash, offer.hints.map(h => h.hintId)))
}

function contextReceipt(ref, proof) {
  // 只有实际的上下文接收凭据才能触发这个处理器
  journal.deliver(ref, 'context-ack', proof.visibleHash, proof.visibleHintIds)
}

function independentResult(ref, receipt) {
  return journal.verify(ref, {
    baseline: receipt.baseline, session: receipt.after,
    targetIdentity: receipt.targetIdentity, exited: receipt.exited,
    evidenceRef: receipt.judgmentSha256
  })
}

function adjudicated(ref, verificationId, review) {
  journal.assess(ref, {
    verificationId, hintId: review.hintId, scope: review.scope,
    truth: review.truth, relevance: review.relevance, error: review.error,
    evidenceRef: review.receiptSha256, supersedes: review.priorAssessmentId
  })
}

function measuredWork(ref, meter) {
  if (!ref) return
  journal.work(ref, {
    workId: id(meter.operation), roundId: meter.round == null ? null : id(meter.round),
    checkId: ref.checkId, hintIds: meter.hintIds, stage: meter.stage,
    attribution: meter.attribution, evidenceRef: meter.receiptSha256,
    started: meter.started, elapsedMs: meter.elapsedMs, blockingMs: meter.blockingMs,
    reads: meter.reads, trials: meter.trials, edits: meter.edits,
    usage: meter.usage, meter: meter.granularity
  })
}
```

- `submit` 直接返回当前提交的引用。关闭收集、标识不全或队列满时可能返回 `null`，宿主照常交付。工单按项目和公开场景分开。版本号和改动哈希参与去重。撤销后再次提交须使用新的宿主版本。发生构建冲突时旧提示失效。
- `offer` 只在同一版本的正常回复中取一次待送达内容。宿主没有这个通道时，保留未送达或未知。改版后旧提示只能标迟到。完整正文的 `visibleHash` 取 `responseHash`。部分送达只列实际可见命题，使用其按原顺序以换行拼接的正文 SHA-256。仅有返回值不能触发 `context-ack`。
- 后续版本在同一工单中自动关联上次提交，也可显式传 `previous`。哈希只能说明内容变化。存在可信响应关联时，宿主可调用 `journal.followup(ref, {nextSubmissionId, modified: true, hintIds, attribution: 'explicit', evidenceRef})`。缺少明确凭据时保留 `temporal-only` 或 `unknown`。存在其他计划和多重原因时不推断提示的单独贡献。
- `verify` 接收已存在的两份隔离验收会话，返回可供判定关联的 ID。验收脚本哈希与公开操作脚本分别记录。必须有对应提交、匹配的脚本和输入、同一验收契约、独立会话和可信的目标与退出见证。重复使用提示会话、目标不明、构建不一致、业务与同伴证据不全都无法产生通过结论。明确的合法保留可单列为 `normal`。普通测试结果不能证明回收。
- `assess` 每次只判一个命题。根据判断时对应的证据选择 `original` 或 `submitted`。合法保留、目标错误、路径错误、过度断言分别编码。漏提示使用空提示 ID 和独立失败回执。更正时追加新事件并引用旧事件。没有裁决凭据时真伪为未知。记录器不会替代人工或独立判卷。
- `work` 中的各个实体标识使用本地摘要。相同物理操作的 `workId` 必须保持一致。用 `null` 表示未测量的数据，只有原生用量可填入 `usage`。缓存是输入的一部分，推理是输出的一部分。核验与修改共用一项工作时只计一次。
- 工单关闭调用 `journal.close(finalRef, 'delivered')`，另有 `abandoned`、`interrupted` 或 `unknown`。没有末次验收，不能推断已修复。可信标识用小写 SHA-256。项目、工单和版本由客户端生成本地代号。具体可选值见[记录类型](records.d.ts)。

## 运行、隔离与故障

[独立写入进程](../../toolbox/natural/writer.mjs)在首次投递后启动。它通过进程间管道接收作业，生产调用不等确认。队列上限 64，最多保留 256 张活跃工单，单作业 JSON 上限 32,768 个字符。记录器不要求交付端同步读盘。进程退出时管道关闭，写入进程处理已接收的事件后退出。进程突然终止、写盘失败、超时或队列满仍可能丢失事件。不能从空目录推断没有提交。

默认输出在 `runs/natural-repairs/<source>/<projectId>/<writer>.jsonl`。每个写入进程只追加自己分片的完整行。不同进程不会同时写同一文件。按事件 ID 合并跨进程重试，冲突隔离。恢复只读取完整行，原分片保持不变。项目目录只记录允许的字段、脱敏后的命题、相对位置与摘要。原始堆、源码、差异、屏幕值、对话和凭据不会复制到记录里。原始采集目录仍应按本地敏感材料管理。

`MEMORY_LAB_RECORDING=off` 可关闭当前进程的收集。`MEMORY_LAB_JOURNAL_DIR` 可以指定本机目录。测试及回放使用独立的 `test`、`replay` 来源。默认命令仅读 `natural`。宿主可读 `journal.health()` 获取本进程投递、落盘、丢弃、重复、迟到和错误计数。这些内存计数不能替代宿主的独立提交总数。故障测试才调用 `drain()`。正常交付路径不等待它。

```powershell
node.exe toolbox/natural/report.mjs
node.exe toolbox/natural/report.mjs --directory "<回归目录>/journal" --source replay
```

[汇总器](../../toolbox/natural/report.mjs)按项目、场景、工具和契约列出原始计数，分开生成与确认收到的命题。可靠救回需首份独立失败、及时收到已证实相关提示、明确关联后续改动、交付版本沿该修改继续且独立通过。误报额外工作只在命题已被判假、有接收凭据且有工作关联时汇总，直接、混合及无法归因的项目分列。各字段的 `known` 是有测量的工作数。没有凭据的成本不能填成零。报告不推算宿主覆盖率、不用小样本外推总体效果。完整研究口径见[设计](README.md)。

## 运行验收

本机隔离回放按正式接口回放三份 B24 记录和 PrimeReact 两个发行状态，另有 7 次绑定检查。共 78 条 v1 事件，全部通过类型校验。12 条提交、12 条检查、12 条送达状态、4 条后续修改、4 条独立验收、4 条命题裁决、26 条成本、4 条关闭。重复投递 3 次已去重，缺行、冲突、错配和孤立记录均为 0。独立验收对应 B24 三次仍存活、PrimeReact 修复版一次释放。历史 Agent 的上下文接收凭据为 0 条。PrimeReact 的版本变化只证明先后关系。以上均排除在自然样本之外。

真实入口检查使用独立开发应用。两个短命令进程分别经 CLI 和 MCP 写入一条观察。证据重读没有增加记录。带改动的试跑写入两个检查和一项试跑工作。弱引用读数由 3 变为 0，但缺少操作对象和同伴的 UI 见证，命令保留退出码 2，没有关联独立通过。指定不可写目标时原本成功的 CLI 仍返回 0。

首轮短进程实测发现退出后漏记。修正前独立检查四种退出时机只写入 1 份。修正独立进程生命周期并在加载复核器前安装管道接收后，四份均落盘。另有[自动化测试](../../test/natural-repairs.test.mjs)覆盖未知、明确归因、误报工作去重、合法保留、队列满、序列化异常、超时、并发重试、缺行恢复和短进程不等待写盘。故障测试使用测试来源，未放入自然记录。
