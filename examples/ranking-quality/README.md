# Retention ranking quality

The benchmark scores one independently labeled object per positive case. Four development cases were measured before the scoring change. Ten cases were reserved until the new algorithm was committed. The frozen protocol is in `plan.json` and the SHA-256 values for the first capture are in `frozen-run.json`. `development-baseline.json` records what the old scorer saw before the change.

## Results

On five held-out positives, Hit@3 rose from 0/5 to 2/5, Hit@10 from 1/5 to 3/5, and MRR from 0.040 to 0.240. Two synthetic targets moved from selected-but-unranked to rank 2. The later target kept rank 5. The five held-out negatives contributed three normal Top 3 suggestions with either scorer and four versus five normal Top 10 suggestions. One additional suggestion came from a bounded, still-filling collection. All 14 anomaly decisions remained unknown. An independent capture changed every one of the 112 snapshot digests and reproduced all 14 case outcomes. [Per-case results](comparison.md) and [repeat measurements](replication.json)

Both real-library positive targets entered the candidate sample. Their final-close paths traversed native edges and a closure, beyond the ranker's supported object properties and array membership. They remained unranked by both versions. The OpenLayers positive used 64 inspected objects with 8 omitted groups and 440 omitted objects inside selected groups. The Choices positive used 57 inspected objects, with 3 and 107 respectively. Both targets appeared inside a representative MemLab trace. Neither was the trace endpoint. The measured gain applies to the tested wrapper patterns. Object-level Hit@10 on these public-library positives remains 0/2.

## Reproduce

Run from the repository root with the locked project dependencies, a local Chrome or Edge installation, Git and tar. The capture script fetches four fixed npm archives on its first run, verifies their pinned SHA-512 values and reuses the local copies thereafter. Each browser context blocks network requests. Use fresh output directories.

```sh
node examples/ranking-quality/capture.mjs runs/quality-fresh
node examples/ranking-quality/measure.mjs runs/quality-fresh all fd21543 runs/fresh-old
node examples/ranking-quality/measure.mjs runs/quality-fresh all de06472 runs/fresh-new
node examples/ranking-quality/measure.mjs runs/quality-fresh all memlab runs/fresh-memlab
node examples/ranking-quality/compare.mjs runs/fresh-old/results.json runs/fresh-new/results.json runs/fresh-memlab/results.json runs/fresh-comparison
```

To replay the original bytes on the measurement machine, use `runs/quality-v1` as the dataset argument to each measure command and supply fresh output directories. The scorer verifies every frozen file before and after each successful analysis. Each engine runs in its own process. Its exact executable, arguments, duration and exit status are in the case's `invocation.json`.

## Capture and scoring

Each case uses a fresh browser context. One mounted object is designated in advance and its heap ID is read through a transient Inspector handle after the mounted snapshot. The handle is released before close. A separate final-snapshot scan checks expected survival. Labels and positive/negative judgments go into a scorer-only sidecar. The candidates CLI receives only the ordinary series, common roots, epoch declaration and fixed sample limits. The MemLab worker receives only three snapshot paths and an output directory.

The benchmark captures a baseline, one mounted target, five closes and one followup. The two rankers read the identical seven-point baseline/close/followup series. The official MemLab 2.0.6 API uses the baseline, mounted target and final followup from the same capture under its default leak filters and clustering. A returned cluster is represented by one trace. The scorer distinguishes its endpoint from an intermediate node. It does not assign an object rank to a cluster. `src/memlab-worker.mjs` sets only the work directory and console presentation. [MemLab project](https://github.com/meta/memlab)

Each positive case contributes one denominator unit to Hit@3, Hit@10 and MRR. A surviving target outside candidate selection or outside the ranked list scores zero. Execution failures, invalid label controls and missing outputs have their own statuses. Every ranking suggestion on a negative case counts as irrelevant to an abnormal condition. The anomaly assessment is recorded independently. Timings include child process startup and analysis, excluding data capture and the scorer's checksum work.

## Case sources

- The synthetic cases exercise direct retention, fixed-width wrappers, dictionary values, tuple elements, a later allocation cohort, finite caches and release at followup.
- The OpenLayers pair uses complete published releases 10.10.0 and 10.11.0. A map target is mounted and cleared. The independently labeled object is its wheel interaction. Other upstream changes are present between these two release builds. [Upstream cleanup](https://github.com/openlayers/openlayers/pull/17640) and [10.11.0 release](https://github.com/openlayers/openlayers/releases/tag/v10.11.0)
- The second public example follows the Vue cookbook's Choices cleanup. A Vue 2.7.16 view mounts a real Choices.js 3.0.3 select. One arm removes its view directly and the other calls the documented destroy method first. The small local fixture uses two options and five cycles. This is an application integration case. [Vue cookbook](https://v2.vuejs.org/v2/cookbook/avoiding-memory-leaks.html)

The results describe these known outcomes at object granularity with caller-declared capture identity. The compact reviewable artifacts contain metrics and hashes. Raw heap snapshots stay in ignored local run directories.
