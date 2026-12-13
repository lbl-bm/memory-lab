# Memory Lab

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

The public repository contains tool code, tests, and the self-contained RxJS example. Historical application replays, third-party checkouts, generated reports, and raw heap snapshots are not included. Heap snapshots can contain application and user data; keep them local unless you have permission to share them.

The opt-in [collaborative editor experiment](experiments/collaboration/README.md) replays two public Tiptap fixes in Node and jsdom. It compares the default CLI, Meta MemLab and scope evidence on recorded heaps. See the [results and limitations](experiments/collaboration/REPORT.md).

The [same-input comparison](experiments/triplet/REPORT.md) runs Meta MemLab with default, broader and custom filters, checks the existing CLI's three-heap compatibility, and tests a frozen prediction on a separate provider package. [Replay and verify](experiments/triplet/README.md) the recorded results locally.

The [paired-view experiment](experiments/ablation/REPORT.md) hides ownership labels and tests one predicted removal at a time. Two of six closing actions produced a precise suggestion. Only one also cleared the same target on the upstream release. [Replay the experiment](experiments/ablation/README.md) or verify the compact records with `node experiments/ablation/verify.mjs`.

### Run a controlled experiment without a browser

With Node.js 24.22.3 and all dependencies installed, run the [versioned experiment](experiments/controlled/README.md) from the repository root.

```sh
node src/cli.mjs experiment run --manifest experiments/controlled/manifest.json
```

The fixture invokes a local synthetic handler under a fixed workload. Meta MemLab and the existing Memory Lab triplet adapter read the same three V8 snapshots. Native `candidates` runs separately on the complete return series. [Recorded inputs, results and limits](experiments/controlled/REPORT.md) include the negative controls and a separate static source check. The SPA contract has only been exercised with a fake page.

For [paired requests and lifecycle controls](experiments/controls/README.md), use the same CLI with `experiments/controls/manifest.json`. The additional tests cover a damaged sibling, delayed completion, worker reuse, logging and pre-existing objects. [Recorded measurements](experiments/controls/REPORT.md) also cover two full scans of a generated million-line TypeScript corpus and two smaller public source packages.

```sh
node src/cli.mjs experiment run --manifest experiments/controls/manifest.json
node src/cli.mjs experiment suggest --source experiments/controls/r1.ts --mapping experiments/controls/node-map.json
```

The suggestion command only emits a proposed procedure. It requires matching metadata to describe a route or a request. The local AST checks remain separate from runtime diagnosis.

The [second-owner control](experiments/second-owner/README.md) tests an export registry that holds a panel after its own subscription has been removed. Run `node --test test/second-owner.test.mjs` to check both the optional static hint and live Node behavior.

The [engine investment pilot](experiments/decision/README.md) separates public calibration from independent browser cases. [Recorded results](experiments/decision/REPORT.md) distinguish candidate endpoints, ownership edges, verified source responsibility and safe repairs. Verify the saved run with `node src/cli.mjs experiment verify --run experiments/decision/evidence`.

The [JupyterLab undo calibration](experiments/undo-baseline/README.md) follows views already present at baseline through disposal and selective release from two history stacks. It audits five identical snapshot inputs in Node/jsdom. Run `pnpm --dir experiments/undo-baseline verify` to check the saved evidence.

The standalone [memsafe source experiment](experiments/memsafe/README.md) follows a receiver through a TypeScript import and closure into module storage. It abstains on the public JupyterLab transfer. Reproduce the optional evidence handoff with `node experiments/memsafe/benchmark.mjs`.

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
