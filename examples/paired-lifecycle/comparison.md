# Paired public lifecycle workflows on Windows

The experiment contrasts one precisely scoped public removal with the ordinary close on an independent run of the same build and route. All analysis and heap files are local. The accepted single-arm engine is R4 bf4010cbd2e2352be84d0b52c4109aa41fa093e5. The final opt-in implementation is ffe6653ec91520dee251753502c9a83268601f61. The original method and review gates were frozen before the two held-out families were scored. An additional background-consumer abstention was specified during code inspection before reading those scores. The revised engine reran every original window on the locked bytes. A new lexical-listener cohort was first collected and scored after the final engine freeze.

## Decision

The preregistered quality gate was missed. R4 remains the accepted default and the paired comparison is an isolated experiment.

Each row gives R4 → paired R11. Historical rows use the identical single-arm fallback. The published rank tiebreaker has no effect on conservative MRR or conservative Hit. A miss contributes zero.

| Acquisition and population | Planned positive targets | Hit@3 | Hit@10 | Conservative Hit @3 / @10 | Conservative MRR | Pure normal reviews @3 / @10 | Mixed non-target reviews @3 / @10 |
|---|---:|---:|---:|---|---:|---|---|
| a history | 48 | 16 → 16 | 17 → 17 | 16/17 → 16/17 | 0.264 → 0.264 | 33/38 → 33/38 | 3/3 → 3/3 |
| a fresh | 11 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 0/0 → 0/0 | 0/0 → 0/0 |
| a held | 5 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 0/0 → 0/0 | 0/0 → 0/0 |
| a publicLibraries | 8 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 0/0 → 0/0 | 0/0 → 0/0 |
| a standardAPI | 3 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 0/0 → 0/0 | 0/0 → 0/0 |
| a overall | 59 | 16 → 16 | 17 → 17 | 16/17 → 16/17 | 0.215 → 0.215 | 33/38 → 33/38 | 3/3 → 3/3 |
| b history | 48 | 16 → 16 | 17 → 17 | 16/17 → 16/17 | 0.264 → 0.264 | 33/38 → 33/38 | 3/3 → 3/3 |
| b fresh | 11 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 0/0 → 0/0 | 0/0 → 0/0 |
| b held | 5 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 0/0 → 0/0 | 0/0 → 0/0 |
| b publicLibraries | 8 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 0/0 → 0/0 | 0/0 → 0/0 |
| b standardAPI | 3 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 0/0 → 0/0 | 0/0 → 0/0 |
| b overall | 59 | 16 → 16 | 17 → 17 | 16/17 → 16/17 | 0.215 → 0.215 | 33/38 → 33/38 | 3/3 → 3/3 |

Each new collection covers 16 workloads in 32 fresh browser processes. The reference differs by one registered public action, except explicit mismatched and invalid controls. The two complete collections are repeats. R9 prefix and full reuse the same underlying historical workloads. Labelled positives that were never selected and invalid comparisons stay in their original denominators.

## Public workflows

OpenLayers 10.10.0 clears a map target in the ordinary arm. The reference first calls the public Map.removeInteraction API for the focused interaction. A separate pair uses 10.11.0 on both arms as a fixed negative. The fix or package version is never contrasted across arms to score a receiver. [Upstream issue](https://github.com/openlayers/openlayers/issues/17497) · [Maintainer-merged fix](https://github.com/openlayers/openlayers/pull/17640) · [Public map API](https://openlayers.org/en/latest/apidoc/module-ol_Map-Map.html)

The first held-out library workflow uses a Vue conditional select and the documented Choices.destroy call before ordinary removal. Real public selection produces the same displayed value in both arms before the action. The native held-out control compares panel close with AbortController.abort for a signal-owned browser registration. It is a controlled application workflow. [Vue cookbook reproduction](https://v2.vuejs.org/v2/cookbook/avoiding-memory-leaks.html) · [DOM Standard](https://dom.spec.whatwg.org/#dom-abortcontroller-abort)

The caller supplies the public action contract and the bracketed observations. Both arms use the same R4 library data and complete DOMDebugger inventories. The candidate adds a mounted checkpoint, an independent reference process, and the public attachment/status observations. The controller hashes actual script bytes and locates original callbacks by source digest, line and column. The existing engine validates the narrow bound/lexical receiver suffix inside each local heap. Only structural motifs cross the process boundary. Repeated source sites, opaque suffixes, a second same-scope consumer and incomplete or wrong UI actions stay unresolved.

## Per-case work and scores

P means a preregistered positive object. N includes intentionally live normal consumers. Rank parentheses give the worst rank in an evidence tie. Review means all entries visible outside the fixed positive labels. Repeated captures and each cost are separate.

| Batch | Case, mode | Labels | R4 → R11 ranks | Non-target @3 / @10 | Paired status | Usual / reference capture s | Extra saved MiB, ready + reference | CLI ms R4 / paired |
|---|---|---|---|---|---|---:|---:|---:|
| r11-dev-a | D1 standard | P | not-selected → not-selected | 0/0 → 0/0 | compared / outside-r4-selection | 5.969 / 5.904 | 9.5 + 56.2 | 1940 / 3109 |
| r11-dev-a | D2 standard | N | absent-at-followup → absent-at-followup | 0/0 → 0/0 | compared / missing-complete-path-contrast | 6.208 / 5.927 | 9.6 + 56.5 | 1853 / 3194 |
| r11-dev-a | D3 second | P, N | holder-growth-not-sustained, holder-growth-not-sustained → multiple-or-missing-scoped-consumers, multiple-or-missing-scoped-consumers | 0/0 → 0/0 | unknown / multiple-or-missing-scoped-consumers | 6.015 / 5.900 | 9.6 + 56.6 | 2074 / 2198 |
| r11-dev-a | D4 saved | N | not-selected → not-selected | 0/0 → 0/0 | compared / other-observed-owner-live | 5.880 / 5.778 | 9.5 + 56.2 | 2112 / 3493 |
| r11-dev-a | D5 wrong | P | not-selected → not-selected | 0/0 → 0/0 | unknown / wrong-or-missing-public-action | 5.855 / 5.953 | 9.5 + 56.4 | 1965 / 2240 |
| r11-dev-a | D6 pending | P | not-selected → not-selected | 0/0 → 0/0 | unknown / public-release-not-observed-complete | 5.933 / 5.911 | 9.5 + 56.4 | 2026 / 2132 |
| r11-dev-a | D7 build-mismatch | P | not-selected → not-selected | 0/0 → 0/0 | unknown / build-or-engine-mismatch | 5.937 / 6.047 | 9.5 + 56.1 | 1884 / 1854 |
| r11-dev-a | D8 route-mismatch | P | not-selected → not-selected | 0/0 → 0/0 | unknown / workflow-or-scope-mismatch | 5.629 / 6.050 | 9.5 + 56.2 | 1757 / 1834 |
| r11-dev-b | D1 standard | P | not-selected → not-selected | 0/0 → 0/0 | compared / outside-r4-selection | 5.962 / 5.991 | 9.5 + 56.2 | 1713 / 2955 |
| r11-dev-b | D2 standard | N | absent-at-followup → absent-at-followup | 0/0 → 0/0 | compared / missing-complete-path-contrast | 5.881 / 5.997 | 9.6 + 56.5 | 1642 / 2924 |
| r11-dev-b | D3 second | P, N | holder-growth-not-sustained, holder-growth-not-sustained → multiple-or-missing-scoped-consumers, multiple-or-missing-scoped-consumers | 0/0 → 0/0 | unknown / multiple-or-missing-scoped-consumers | 5.942 / 6.134 | 9.6 + 56.6 | 1745 / 1801 |
| r11-dev-b | D4 saved | N | not-selected → not-selected | 0/0 → 0/0 | compared / other-observed-owner-live | 5.859 / 5.879 | 9.5 + 56.2 | 1761 / 2912 |
| r11-dev-b | D5 wrong | P | not-selected → not-selected | 0/0 → 0/0 | unknown / wrong-or-missing-public-action | 5.848 / 6.003 | 9.5 + 56.4 | 1667 / 1857 |
| r11-dev-b | D6 pending | P | not-selected → not-selected | 0/0 → 0/0 | unknown / public-release-not-observed-complete | 5.962 / 5.903 | 9.5 + 56.4 | 1754 / 2031 |
| r11-dev-b | D7 build-mismatch | P | not-selected → not-selected | 0/0 → 0/0 | unknown / build-or-engine-mismatch | 5.922 / 5.948 | 9.5 + 56.2 | 1906 / 1855 |
| r11-dev-b | D8 route-mismatch | P | not-selected → not-selected | 0/0 → 0/0 | unknown / workflow-or-scope-mismatch | 6.071 / 5.987 | 9.5 + 56.2 | 1797 / 1826 |
| r11-held-a | H1 standard | P | not-selected → not-selected | 0/0 → 0/0 | compared / outside-r4-selection | 4.021 / 4.069 | 5.0 + 31.0 | 1628 / 2285 |
| r11-held-a | H2 clean | N | absent-at-followup → absent-at-followup | 0/0 → 0/0 | compared / missing-complete-path-contrast | 3.981 / 3.994 | 5.0 + 31.0 | 1461 / 2287 |
| r11-held-a | H3 second | P, N | not-selected, not-selected → not-selected, not-selected | 0/0 → 0/0 | unknown / multiple-or-missing-scoped-consumers | 4.035 / 3.906 | 5.0 + 31.4 | 1462 / 1733 |
| r11-held-a | H4 saved | N | not-selected → not-selected | 0/0 → 0/0 | compared / other-observed-owner-live | 4.024 / 4.095 | 5.0 + 31.1 | 1599 / 2549 |
| r11-held-a | H5 mounted | N | not-selected → not-selected | 0/0 → 0/0 | unknown / ordinary-scope-still-open-or-unsettled | 4.058 / 3.982 | 5.0 + 31.2 | 1660 / 1787 |
| r11-held-a | H6 standard | P | not-selected → not-selected | 0/0 → 0/0 | compared / outside-r4-selection | 3.291 / 3.373 | 3.8 + 24.8 | 1520 / 2244 |
| r11-held-a | H7 side | P, N | not-selected, not-selected → not-selected, not-selected | 0/0 → 0/0 | compared / outside-r4-selection | 3.220 / 3.151 | 3.8 + 24.8 | 1449 / 2305 |
| r11-held-a | H8 ambiguous | P, N | not-selected, not-selected → not-selected, not-selected | 0/0 → 0/0 | compared / ambiguous-receiver-mapping | 3.194 / 3.132 | 3.8 + 24.8 | 1476 / 2216 |
| r11-held-b | H1 standard | P | not-selected → not-selected | 0/0 → 0/0 | compared / outside-r4-selection | 4.032 / 3.971 | 5.0 + 31.0 | 1515 / 2174 |
| r11-held-b | H2 clean | N | absent-at-followup → absent-at-followup | 0/0 → 0/0 | compared / missing-complete-path-contrast | 4.031 / 3.960 | 5.0 + 31.0 | 1283 / 2194 |
| r11-held-b | H3 second | P, N | not-selected, not-selected → not-selected, not-selected | 0/0 → 0/0 | unknown / multiple-or-missing-scoped-consumers | 4.148 / 4.049 | 5.0 + 31.4 | 1405 / 1546 |
| r11-held-b | H4 saved | N | not-selected → not-selected | 0/0 → 0/0 | compared / other-observed-owner-live | 3.987 / 3.973 | 5.0 + 31.1 | 1392 / 2167 |
| r11-held-b | H5 mounted | N | not-selected → not-selected | 0/0 → 0/0 | unknown / ordinary-scope-still-open-or-unsettled | 3.684 / 4.003 | 5.0 + 31.2 | 1396 / 1489 |
| r11-held-b | H6 standard | P | not-selected → not-selected | 0/0 → 0/0 | compared / outside-r4-selection | 3.254 / 3.349 | 3.8 + 24.8 | 1207 / 1943 |
| r11-held-b | H7 side | P, N | not-selected, not-selected → not-selected, not-selected | 0/0 → 0/0 | compared / outside-r4-selection | 3.142 / 3.347 | 3.8 + 24.8 | 1209 / 1954 |
| r11-held-b | H8 ambiguous | P, N | not-selected, not-selected → not-selected, not-selected | 0/0 → 0/0 | compared / ambiguous-receiver-mapping | 3.144 / 3.122 | 3.8 + 24.8 | 1214 / 1912 |

The independent attachment button reads a public API result or rendered component state before the common close. A pending release and an unrelated button are invalid comparisons. The same role, action sequence, ordinary UI values, build digest, browser profile and document route must match. The first visible consumer is checked after settling and followup. The paired label getter releases transient handles before closing and is read only by the evaluation harness.

| Batch | Case | Same build / route / pre-UI | Value before (usual / reference) | Active attachment before common close (usual / reference) | Public action | Post main / secondary counts, usual / reference | Label present at followup, usual / reference |
|---|---|---|---|---|---|---|---|
| r11-dev-a | D1 | true/true/true | 3 / 3 | 1 / 0 | #release done | 0/0 / 0/0 | true / false |
| r11-dev-a | D2 | true/true/true | 3 / 3 | 1 / 0 | #release done | 0/0 / 0/0 | false / false |
| r11-dev-a | D3 | true/true/true | 3 / 3 | 1 / 0 | #release done | 1/0 / 1/0 | true,true / false,true |
| r11-dev-a | D4 | true/true/true | 3 / 3 | 1 / 0 | #release done | 0/0 / 0/0 | true / true |
| r11-dev-a | D5 | true/true/true | 3 / 3 | 1 / 1 | #other-action no completion | 0/0 / 0/0 | true / true |
| r11-dev-a | D6 | true/true/true | 3 / 3 | 1 / 1 | #release pending | 0/0 / 0/0 | true / true |
| r11-dev-a | D7 | false/true/true | 3 / 3 | 1 / 0 | #release done | 0/0 / 0/0 | true / false |
| r11-dev-a | D8 | true/false/true | 3 / 3 | 1 / 0 | #release done | 0/0 / 0/0 | true / false |
| r11-dev-b | D1 | true/true/true | 3 / 3 | 1 / 0 | #release done | 0/0 / 0/0 | true / false |
| r11-dev-b | D2 | true/true/true | 3 / 3 | 1 / 0 | #release done | 0/0 / 0/0 | false / false |
| r11-dev-b | D3 | true/true/true | 3 / 3 | 1 / 0 | #release done | 1/0 / 1/0 | true,true / false,true |
| r11-dev-b | D4 | true/true/true | 3 / 3 | 1 / 0 | #release done | 0/0 / 0/0 | true / true |
| r11-dev-b | D5 | true/true/true | 3 / 3 | 1 / 1 | #other-action no completion | 0/0 / 0/0 | true / true |
| r11-dev-b | D6 | true/true/true | 3 / 3 | 1 / 1 | #release pending | 0/0 / 0/0 | true / true |
| r11-dev-b | D7 | false/true/true | 3 / 3 | 1 / 0 | #release done | 0/0 / 0/0 | true / false |
| r11-dev-b | D8 | true/false/true | 3 / 3 | 1 / 0 | #release done | 0/0 / 0/0 | true / false |
| r11-held-a | H1 | true/true/true | two / two | 1 / 0 | #release done | 0/0 / 0/0 | true / false |
| r11-held-a | H2 | true/true/true | two / two | 1 / 0 | #release done | 0/0 / 0/0 | false / false |
| r11-held-a | H3 | true/true/true | two / two | 1 / 0 | #release done | 1/0 / 1/0 | true,true / false,true |
| r11-held-a | H4 | true/true/true | two / two | 1 / 0 | #release done | 0/0 / 0/0 | true / true |
| r11-held-a | H5 | true/true/true | two / two | 1 / 0 | #release done | 1/0 / 1/0 | true / true |
| r11-held-a | H6 | true/true/true | active / active | 1 / 0 | #release done | 0/0 / 0/0 | true / false |
| r11-held-a | H7 | true/true/true | active / active | 1 / 0 | #release done | 0/1 / 0/1 | true,true / false,true |
| r11-held-a | H8 | true/true/true | active / active | 1 / 0 | #release done | 0/0 / 0/0 | true,true / false,true |
| r11-held-b | H1 | true/true/true | two / two | 1 / 0 | #release done | 0/0 / 0/0 | true / false |
| r11-held-b | H2 | true/true/true | two / two | 1 / 0 | #release done | 0/0 / 0/0 | false / false |
| r11-held-b | H3 | true/true/true | two / two | 1 / 0 | #release done | 1/0 / 1/0 | true,true / false,true |
| r11-held-b | H4 | true/true/true | two / two | 1 / 0 | #release done | 0/0 / 0/0 | true / true |
| r11-held-b | H5 | true/true/true | two / two | 1 / 0 | #release done | 1/0 / 1/0 | true / true |
| r11-held-b | H6 | true/true/true | active / active | 1 / 0 | #release done | 0/0 / 0/0 | true / false |
| r11-held-b | H7 | true/true/true | active / active | 1 / 0 | #release done | 0/1 / 0/1 | true,true / false,true |
| r11-held-b | H8 | true/true/true | active / active | 1 / 0 | #release done | 0/0 / 0/0 | true,true / false,true |

## Stage and holder evidence

Every original handler/receiver ID is scoped to its own epoch. For every mapped original the machine file gives ready, back 1–3 and followup, both original handler IDs and typed slot chains, each public event scope and source site. The independent flat-heap audit checks whether the original registration remains on the same owner, whether the original suffix still exists, and whether the receiver remains anywhere in that arm’s heap. A disappeared registration can coexist with a surviving receiver.

| First collection | Original scoped event | Usual path(s) | Reference path(s) | Other witnessed holders | Object decision |
|---|---|---|---|---|---|
| D1 | keydown, keyup | same-registration-and-receiver | absent-at-owner | none witnessed | outside-r4-selection |
| D2 | keydown, keyup | absent-at-owner | absent-at-owner | none witnessed | missing-complete-path-contrast |
| D3 | — | — | — | — | multiple-or-missing-scoped-consumers |
| D4 | keydown, keyup | same-registration-and-receiver | absent-at-owner | #saved click both-persist | other-observed-owner-live |
| D5 | — | — | — | — | wrong-or-missing-public-action |
| D6 | — | — | — | — | public-release-not-observed-complete |
| D7 | — | — | — | — | build-or-engine-mismatch |
| D8 | — | — | — | — | workflow-or-scope-mismatch |
| H1 | keyup, keydown, click, touchmove, touchend, mousedown, mouseover | same-registration-and-receiver | absent-at-owner | none witnessed | outside-r4-selection |
| H2 | keyup, keydown, click, touchmove, touchend, mousedown, mouseover | absent-at-owner | absent-at-owner | none witnessed | missing-complete-path-contrast |
| H3 | — | — | — | — | multiple-or-missing-scoped-consumers |
| H4 | keyup, keydown, click, touchmove, touchend, mousedown, mouseover | same-registration-and-receiver | absent-at-owner | #saved click both-persist | other-observed-owner-live |
| H5 | — | — | — | — | ordinary-scope-still-open-or-unsettled |
| H6 | input | same-registration-and-receiver | absent-at-owner | none witnessed | outside-r4-selection |
| H7 | input | same-registration-and-receiver | absent-at-owner | #side-events input both-persist | outside-r4-selection |
| H8 | input | unmapped | unmapped | none witnessed | ambiguous-receiver-mapping |

A single remaining response or a collected object does not prove causality. D4/H4 explicitly save the same receiver through a separately usable control. The original event paths can disappear while the saved consumer remains responsive. H7 exercises a different, normal receiver in a different public scope. No statement covers owners outside the captured scopes, native or shared application dispatch without an individually verified receiver suffix, unaudited capture origins or production populations. A consumer that has no observable public UI and no mapped registration motif cannot be independently ruled out. A remove/re-add of exactly the same listener between every observed checkpoint can leave the same observable path.

## Historical replay, identity checks and cost

Collection a replayed 116 original historical windows. The single-arm semantic reports and raw Markdown matched R4 on 116/116. The historical positive denominator is 48. Fresh sampled objects totalled 1024. Paired comparison used 108 additional heap parses; 9/16 pairs passed the preconditions. Reference acquisition took 77.172 s and wrote 680.7 MiB in this collection.

Collection b replayed 116 original historical windows. The single-arm semantic reports and raw Markdown matched R4 on 116/116. The historical positive denominator is 48. Fresh sampled objects totalled 1024. Paired comparison used 108 additional heap parses; 9/16 pairs passed the preconditions. Reference acquisition took 77.616 s and wrote 680.8 MiB in this collection.

Each arm saves six heap snapshots and discards six identity primers. The case tables charge the original arm’s additional mounted-state heap and the entire independent reference, compared with a five-heap R4 series. The reference-arm wall time includes collection and the independent scorer observation. Separate elapsed time for the usual mounted-state heap, attestation, and discarded primers was not recorded. The paired analysis is a separate bounded worker with 64 MiB per heap, 512 MiB cumulative input, a 90 s deadline and 768 MiB peak RSS. Base candidate analysis retains its R4 limits. Joint and base worker peaks are measured separately. Timing control alternates the stock R4 and paired R11 CLI order over the two acquisition bytes.

| Case | Serial wall median ms, R4 → paired | Peak worker RSS MiB | Median extra analysis ms |
|---|---:|---:|---:|
| D1 | 1370.5 → 2386.5 | 250.2 → 250.3 | 871.5 |
| H1 | 1074 → 1775 | 191.8 → 198.4 | 554.5 |
| H7 | 971.5 → 1522 | 165.5 → 166.1 | 458.5 |
| S3 | 1013 → 1569.5 | 167.6 → 168.6 | 466.5 |

In derived diagnostic copies of D1, H6 and the promoted S3, every reference heap object, registration and receiver identity was shifted by 2^32. All remapped paths, decisions and usual-arm ranks were checked without moving any production label. Reused epochs and digest mismatches returned unknown and retained the base ranks. These diagnostic encodings do not contribute extra test targets.

The full tracking suite passed 259/261 on R11 and 254/256 on R4. Both inherited failures are the separate high-in-degree scheduler regression and the missing scripts/rxjs-lineage-gc-control.mjs. The isolated R10 branch contains the scheduler fix. The early collector could not resolve transient DOM wrappers before a baseline. The final ordinary toolbar holds only its permanent UI controls. All scored inputs were captured after this correction. The experiment excludes live private apps and cancelled blind tests.

## Reproduction

Use the Windows checkout with the original sibling history directories and the offline dependency store. Every output directory must be new. The full replay verifies the local frozen manifests on both sides of every CLI invocation. Capturing into a new parent produces new object IDs and hashes; compare these separately with recapture mode.

~~~powershell
node --test test/paired-workflow.test.mjs test/retention-ranking.test.mjs test/listener-witness.test.mjs
node src/cli.mjs candidates --rank-retention --series runs/locked/r11-held-a/H7/usual/series.json --paired-workflow runs/locked/r11-held-a/H7/pair.json --output runs/manual-pair
node src/cli.mjs candidates --rank-retention --series runs/locked/r11-held-a/H7/usual/series.json --output runs/manual-single
node examples/paired-lifecycle/replay.mjs runs/recheck runs/locked locked
~~~

A fresh collection uses capture.mjs with a new directory for each combination of development or held-out and order 0 or 1. For the separate final-freeze cohort use confirmation with orders 0 and 1. Keep r11-dev-a, r11-dev-b, r11-held-a, r11-held-b, r11-confirm-a and r11-confirm-b under that parent. Then pass the parent and recapture to replay.mjs. Acquisition needs only the cached published assets, Playwright and local Chromium. Machine results include every old miss, individual target ID/tie/rank, omission, guard reason, public state, arm construction time, actual resource work and the full unchanged base ranking.

## Independent confirmation after the final scoring freeze

The three lexical-listener workflows were preregistered separately. Each arm dispatches ordinary browser events through the public EventTarget API. The reference uses removeEventListener. These cases have their own denominator and cannot pass the original gate. S2 has one visible main widget and a distinct background receiver on document. S3 has a live receiver in a different public scope.

| Acquisition and case | R4 → paired target ranks | Non-target @3 / @10 | Usual / reference capture s | Extra saved MiB, ready + reference | Before value (usual / reference) | Main / other after close (usual / reference) | Decision on main |
|---|---|---|---|---:|---|---|---|
| r11-confirm-a S1 | not-selected → not-selected | 0/0 → 0/0 | 2.530 / 2.412 | 3.8 + 24.2 | active / active | active,  / active,  | outside-r4-selection |
| r11-confirm-a S2 | holder-growth-not-sustained, holder-growth-not-sustained → another-scoped-consumer-persists, missing-complete-path-contrast | 0/0 → 0/0 | 2.400 / 2.368 | 3.8 + 24.2 | active / active | active, active / active, active | another-scoped-consumer-persists |
| r11-confirm-a S3 | holder-growth-not-sustained, holder-growth-not-sustained → 1, holder-growth-not-sustained | 0/0 → 0/0 | 2.369 / 2.226 | 3.8 + 24.2 | active / active | active, active / active, active | scoped-path-contrast |
| r11-confirm-b S1 | not-selected → not-selected | 0/0 → 0/0 | 2.458 / 2.454 | 3.8 + 24.2 | active / active | active,  / active,  | outside-r4-selection |
| r11-confirm-b S2 | holder-growth-not-sustained, holder-growth-not-sustained → another-scoped-consumer-persists, missing-complete-path-contrast | 0/0 → 0/0 | 2.373 / 2.476 | 3.8 + 24.2 | active / active | active, active / active, active | another-scoped-consumer-persists |
| r11-confirm-b S3 | holder-growth-not-sustained, holder-growth-not-sustained → 1, holder-growth-not-sustained | 0/0 → 0/0 | 2.426 / 2.345 | 3.8 + 24.2 | active / active | active, active / active, active | scoped-path-contrast |

r11-confirm-a with 3 preregistered positive objects: conservative Hit@3 0 → 1, Hit@10 0 → 1, conservative MRR 0.000 → 0.333. Same-scope background receiver: another-scoped-consumer-persists.

r11-confirm-b with 3 preregistered positive objects: conservative Hit@3 0 → 1, Hit@10 0 → 1, conservative MRR 0.000 → 0.333. Same-scope background receiver: another-scoped-consumer-persists.

## Optional review of pair diagnostics

Top 3 and Top 10 count the entire visible ranked list at those cutoffs. Opening the paired diagnostic report exposes additional objects and individual path transitions even when no case enters the ranked list. Two events on one receiver take two transition rows. The machine file retains those rows in full.

| Acquisition | Population | All path transitions / receiver decisions | Pure normal non-target paths / decisions | Mixed non-target paths / decisions | Evidence-only objects outside selection |
|---|---|---:|---:|---:|---:|
| a | primary | 34 / 10 | 20 / 4 | 2 / 1 | 4 |
| a | additional | 5 / 4 | 0 / 0 | 2 / 1 | 1 |
| b | primary | 34 / 10 | 20 / 4 | 2 / 1 | 4 |
| b | additional | 5 / 4 | 0 / 0 | 2 / 1 | 1 |

## CLI completion and selection limit

A bounded incomplete report returns native CLI exit code 2. A conditional rank in such a report covers only the sampled objects. Unselected positives and invalid comparisons remain in the planned denominator.

Collection a: historical CLI outcomes completed / exit 0 (54), incomplete / exit 2 (62). Primary incomplete / exit 2 (16). Independent confirmation incomplete / exit 2 (3). Primary selected 1 of 11 labelled positives. The paired diagnostics found 4 receivers with path evidence outside the fixed R4 sample.

Collection b: historical CLI outcomes completed / exit 0 (54), incomplete / exit 2 (62). Primary incomplete / exit 2 (16). Independent confirmation incomplete / exit 2 (3). Primary selected 1 of 11 labelled positives. The paired diagnostics found 4 receivers with path evidence outside the fixed R4 sample.


## Public-library coverage on the first acquisition

D1 produced 2 scoped action-dependent registration paths on the labelled receiver. R4 selected that object: false. R4 → R11 rank miss → miss. Paired object result outside-r4-selection. Candidate screening: family-outside-group-budget, family rank 23 of 50 screened, 16 groups sampled.

H1 produced 7 scoped action-dependent registration paths on the labelled receiver. R4 selected that object: false. R4 → R11 rank miss → miss. Paired object result outside-r4-selection. Candidate screening: family-outside-group-budget, family rank 37 of 63 screened, 16 groups sampled.

H6 produced 1 scoped action-dependent registration paths on the labelled receiver. R4 selected that object: false. R4 → R11 rank miss → miss. Paired object result outside-r4-selection. Candidate screening: family-outside-group-budget, family rank 31 of 34 screened, 16 groups sampled.

H7 produced 1 scoped action-dependent registration paths on the labelled receiver. R4 selected that object: false. R4 → R11 rank miss → miss. Paired object result outside-r4-selection. Candidate screening: family-outside-group-budget, family rank 18 of 34 screened, 16 groups sampled.
