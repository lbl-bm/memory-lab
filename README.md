# Memory Lab

## 修复覆盖检查

Memory Lab 1.1 帮助开发者验证修复是否真正生效。用[工具箱](toolbox/README.md)对补丁后的版本运行同一组打开、操作和关闭动作。检查结果列出已解释的引用、尚未解释的引用和建议核验的清理动作。已有匹配的堆会话时，可以直接运行 `node toolbox/cli.mjs review --session <session-directory>` 复查。

**VChart 的三份补丁都清理了图表的 `rendered` 回调，但滑块仍通过另一条路径持有已退出的 `Player`。** 冻结版在提交时主动提示 0/3，补采无目标堆后仍为 0/3。1.1 在每份补丁都有对应堆采集、没有预设目标或退出 DOM 线索的条件下，自动识别目标 3/3，主动提示 3/3。

```text
HTMLDocument → touchmove 监听器 → _Slider → DiscretePlayer → end 回调 → Player
```

检查建议核对滑块是否用原回调和相同的 `capture` 移除了监听器，再检查下层组件是否退订回调并释放子组件。上游修复版未触发。PrimeReact 原版的目标识别为 1/1，修复版未触发。对照工作台的合法缓存误报 0/3，对象池误报 0/2。样本不足以估计总体误报率。

- **候选只作线索。** 工具能观察到持有路径。业务方仍需确认对象是否应当释放，并独立验证回收、其他活跃实例和重新打开的行为。没有补丁后证据时，静默不能证明通过。
- **普通数组有识别条件。** 新采集需要逐轮身份记录，且同一个公开数组直接追加并持续持有三代不同的退出对象，索引递增且后续未被替换。私有数组可能漏报，合法缓存也可能符合这一结构。
- **自然样本仍待积累。** [本机记录](experiments/natural-repairs/implementation.md)已接入绑定的补丁后检查和试跑。外部 Agent 的正式交付需要宿主发送提交事件。验收时自然提交为 0，尚未验证提示能否提高一次修复成功率或降低含误报的总成本。

查阅 [v1.1 版本说明与实验归档](docs/v1.1.md)、[回归验收](experiments/exit-regression/README.md)和[实际提示](experiments/exit-regression/responsibility.md)。

## Earlier studies

To test a diagnosis against a competing explanation, use the [prediction check](experiments/rivals/agent.md) from any local coding agent. It takes JSON on standard input. Use the [paired study](experiments/rivals/README.md) to see how the extra step affected decisions and repairs.

The [large frontend study](experiments/large-ui/README.md) tests independent diagnosis and repair on upstream Monaco, Ace and ECharts releases. See the [Windows guide](experiments/large-ui/replay.md) to check the results or rebuild the browser controls.

The [hypothesis verification study](experiments/refutation/README.md) includes five self-contained browser scenarios, paired source and tool-assisted decisions, and independent patch checks. Its [Windows reproduction guide](experiments/refutation/replay.md) covers the source pilots, negative control and two simultaneous retaining paths.

The [five-arm study](experiments/ablation/README.md) compares source review, default Meta MemLab, retaining paths and targeted identity checks. See the [agent workflow](experiments/ablation/agent.md) for choosing a single verification step and reporting its limits.

For repeated closes in one V8 instance, `candidates --rank-retention` can rank persistent holding paths for review. See the [usage guide and review of 12 experimental branches](docs/experimental-branches.md) for the required inputs, controls and limits.

A local CLI for collecting and analyzing JavaScript memory evidence. It can compare heap snapshots, identify object growth, trace retaining paths, and collect source location clues. Those clues are not by themselves proof of a leak or of what should be fixed.

## Get started

Requires Node.js 22.18 or newer and pnpm.

```sh
pnpm install --prod --frozen-lockfile --ignore-scripts
pnpm run check
node src/cli.mjs --help
```

The included RxJS example is a small, intentionally constructed before/after case. It requires a Chromium-based browser; set MEMORY_LAB_CHROME if the executable is not automatically detected.

```sh
node src/cli.mjs verify-project --config examples/rxjs-project/project.json --output ./runs/example
```

For the test suite and optional MemLab comparison, install development dependencies with pnpm install --frozen-lockfile --ignore-scripts, then run pnpm test.

For projects with a local UI scenario, [track two related instances in the same Chrome session](experiments/joint/README.md) with `node tools/ownership.mjs --help`. An agent can select a parent by its child's fields, trace both retaining paths, and check competing references independently. See the [previous single-instance comparison](experiments/ownership/README.md) for the original scores.

The public repository contains tool code, tests, and the self-contained RxJS example. Historical application replays, third-party checkouts, generated reports, and raw heap snapshots are not included. Heap snapshots can contain application and user data; keep them local unless you have permission to share them.

### Run the controlled Node experiment

With development dependencies installed, run this offline synthetic check.

```sh
node src/cli.mjs experiment run --manifest examples/controlled-node.json
```

Version 1 runs one shared queue in a fresh Node process per cleanup policy.
Only cleanup varies. The seed, wait and GC count apply to all three runs.
Every checkpoint repeats the wait and explicit GC before capture. Each run
uses its own baseline, target and followup. Snapshot IDs are local to that run.

| Cleanup | Request released | Peer advances | Safe repair |
| --- | --- | --- | --- |
| Retain the request | No | Yes | Reference only |
| Delete only the request | Yes | Yes | Yes |
| Clear the queue | Yes | No | No |

The fixture has one uniquely named request after baseline. The Memory Lab object
census checks its ID at followup. A safe repair requires confirmed retention in
the reference, release in the trial, a correct response and a working peer.
Missing or ambiguous measurements are `null`. A measured empty result can be zero.

The census and Meta MemLab's offline analysis receive the same ordered files
within a trial. The command verifies phases, sizes and SHA-256 before each
reader and after analysis. Only `evidence: off` is supported. MemLab candidate
counts do not determine the score. The native candidates command requires three
completed returns and is outside this triplet check. Browser and independent
holdout cases remain untested.

The command emits JSON and cleans up its temporary snapshots on exit. Exit 0
means all controls behaved as expected and MemLab ran. Exit 2 means incomplete
controls or unavailable or failed MemLab analysis. Exit 1 indicates an invalid
manifest, capture or integrity failure.

### Resume a run as an engineer or an agent

To run new Meta MemLab analysis, install with
`pnpm install --frozen-lockfile --ignore-scripts` (without `--prod`).
A production-only install can still read captures and attached analyses.

`handoff` is a read-only view of a capture. To transfer a hashed run, copy the
whole run directory without renaming it or changing its internal layout. Pass
the recipient's run path to the same CLI; no new capture is needed:

```sh
node src/cli.mjs handoff --run <run-directory>
node src/cli.mjs handoff --run <run-directory> --json
```

The default view shows the capture stage, evidence files, and a copyable
analysis command when evidence is ready. JSON exposes the same evidence
with a versioned run record and a `nextActions[].argv` array for direct process
execution without shell interpolation. If the capture reached a follow-up
phase, analysis uses that snapshot rather than the first return snapshot.
Incomplete capture, missing evidence, and analysis failure do not imply a leak
or a successful repair.

After running the suggested analysis command, add
`--analysis <path-to-the-run's-analysis.json>` to see the result alongside the
same capture. The report is checked against the phase it actually analyzed.
A fresh handoff still recommends follow-up when available; a direct
`analyze --run` without `--final-phase` defaults to the first return (`final`).
Meta MemLab candidates are still hypotheses for review, even if
there are zero candidates. This command never modifies source, captures new
evidence, or asserts that a repair works. Keep run artifacts local: they can
contain application data.

New captures hash snapshot bytes while writing. Analysis and handoff check the
selected phases and keep the exact input digests. Changed or missing evidence
cannot attach an old candidate report to the run. Old captures are readable
with `legacy-unverified` provenance at their original location. Reopening a
copied analysis requires its input digests and intact analysis subdirectory.
Source/configuration paths are producer-side context only; copying evidence
does not copy the application or make its scenario replayable.

### Check one declared release rule

```sh
node src/cli.mjs repair-check --before <before-run> --after <after-run> --contract <rule.json>
```

Use two captures with snapshots and the same self-contained scenario. The
scenario must implement a follow-up hook, complete its functional assertions
in both runs, and emit a nonnegative integer count from `observe` at follow-up.
Do not change scenario dependencies between runs; the CLI compares the
top-level scenario digest, not its dependency graph. The rule JSON fields are
`schemaVersion` (currently `0.1.0`), `id`, `owner`, `releasePoint`,
`expectationSource`, `diagnosticKey` and `maxRetained`. The check exits 0
only if the **selected** count breaks the limit before and meets it after
under the matched workflow. A clean baseline or improvement on a different
rule is not a repair result. Add `--json` for structured output. A passed rule
does not prove object collection or that the project has no other leaks.
