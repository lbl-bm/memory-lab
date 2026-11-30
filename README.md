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

## Rank persistent retention leads after repeated closes

```sh
node src/cli.mjs candidates --rank-retention --series series.json --output runs
node examples/retention-ranking/verify.mjs --compare-baseline
```

Supply a baseline, at least three consecutive post-close `back` snapshots and optionally one `followup`. The series needs declared root IDs, an explicit same-isolate statement and a session label in `identity.epochId` or on every point. If any point carries an epoch label, every point must match. Identity and epoch are caller declarations. Keep the snapshot files immutable during analysis.

The flag adds `retentionRanking` to the candidate report. Its ranks order persistent retention **within the inspected sample**. `scope` gives the inspected object count, selected and omitted groups, and omitted objects within selected groups. Objects in omitted groups are not enumerated. Baseline-existing objects, objects outside screened families and unsupported paths can be missed. Markdown shows up to ten ranked objects. The JSON contains every selected row, including unranked rows and their reasons.

`anomalyAssessment.status` is `unknown` for every outcome of this heap-only command. An unbounded list and a capacity-ten cache can both retain 0, 1, 2, 3, 4, 5, 5 entries. The snapshots supply no independent capacity, release obligation or intervention. A full cache that evicts entries can stay unranked. Neither a rank nor an empty list determines expected lifetime.

The displayed path and its slot labels belong to the last `back` checkpoint, identified by phase and cycle in each candidate's `path.checkpoint` and in each scored row's `observedPath.checkpoint`. It is one observed route from a declared root. For each checkpoint in `checkpoints`, `observations` rechecks object IDs, named properties and array membership along that route. Element indices can move. A false entry leaves other routes and the current holder unresolved. `occupancy` counts distinct direct object children of the **last-back holder** at each checkpoint, even if the target has moved. Internal, weak, native and prototype edges are outside this policy.

A lead needs that chain at the last two closes and at a measured followup. Holder occupancy must grow across both of the last two close-to-close intervals and finish above all earlier counts at the final close. When a baseline-absent immediate holder consistently has exactly one object child on the observed chain, its parent's independently measured growth can qualify one representative per growing parent. The row records that parent's ID and occupancy separately. Sorting uses consecutive closes with the chain, then growth across those two intervals, then direct-holder evidence before indirect evidence. Heap ID breaks exact ties.

The verifier uses five local synthetic Node processes and invokes the public CLI. Oracles stay separate from the series. It exercises a growing list, a still-filling cache, a saturated cache with real evictions, immediate release and a holder transfer at followup. It also checks sample omissions and insufficient evidence. The optional `--compare-baseline` reads the CLI sources at local Git revision `f2903f0` using Git and tar. It compares both CLIs on the same series, including Markdown bytes, report data, stable stdout fields and exit status. Runtime measurements and output locations vary between workers. Each run writes its own local snapshots, reports and `acceptance.json` under the ignored `runs/` directory.
