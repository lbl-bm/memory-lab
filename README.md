# Memory Lab

To test a diagnosis against a competing explanation, use the [prediction check](experiments/rivals/agent.md) from any local coding agent. It takes JSON on standard input. Use the [paired study](experiments/rivals/README.md) to see how the extra step affected decisions and repairs.

The [large frontend study](experiments/large-ui/README.md) tests independent diagnosis and repair on upstream Monaco, Ace and ECharts releases. See the [Windows guide](experiments/large-ui/replay.md) to check the results or rebuild the browser controls.

The [hypothesis verification study](experiments/refutation/README.md) includes five self-contained browser scenarios, paired source and tool-assisted decisions, and independent patch checks. Its [Windows reproduction guide](experiments/refutation/replay.md) covers the source pilots, negative control and two simultaneous retaining paths.

The [five-arm study](experiments/ablation/README.md) compares source review, default Meta MemLab, retaining paths and targeted identity checks. See the [agent workflow](experiments/ablation/agent.md) for choosing a single verification step and reporting its limits.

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
