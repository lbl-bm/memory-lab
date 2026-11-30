# R19 paired comparisons

All 36 cases use the pinned bytes. The object queue for R4, archived R14 and R19 is empty in every case. The attributed receiver queues of archived R14 and R19 are also empty. For each positive denominator in a row, Hit@1, Hit@3, Hit@10 and reciprocal rank are all zero. A zero denominator has no rate. R4 has no action-attribution queue. Raw local paths have no object rank. The JSON includes all three per-target domains, non-target review counts at every cutoff, original rows, reason codes and exact CLI paths.

| Rep | Workflow / control | Physical / qualified / abnormal targets | R14 raw marked focus | R19 checked consumption and sibling | R19 receiver verdict | All / required expanded items | R4 literal paths | R19 cold ms | Pair acquisition s |
|---|---|---:|---:|---:|---|---:|---:|---:|---:|
| a | download-omission | 1 / 1 / 1 | 1 | 1 | outside-r4-selection | 4 / 2 | 59 | 1234 | 7.54 |
| a | download-normal | 1 / 1 / 0 | 1 | 1 | outside-r4-selection | 4 / 2 | 59 | 1230 | 7.67 |
| a | download-automatic | 0 / 0 / 0 | 0 | 0 | delivery-already-present-in-common-workflow | 3 / 0 | 59 | 1235 | 7.95 |
| a | download-wrongBytes | 1 / 0 / 0 | 1 | 0 | consumption-content-or-timing-mismatch | 4 / 2 | 59 | 1306 | 8.18 |
| a | download-siblingDrift | 1 / 0 / 0 | 1 | 0 | sibling-destination-content-changed | 4 / 2 | 59 | 1229 | 8.43 |
| a | download-delayed | 1 / 0 / 0 | 1 | 0 | consumption-content-or-timing-mismatch | 4 / 2 | 59 | 1239 | 10.09 |
| a | download-aa | 0 / 0 / 0 | 0 | 0 | wrong-or-missing-public-action | 1 / 1 | 59 | 1242 | 7.99 |
| a | download-collision | 1 / 1 / 1 | 0 | 1 | ambiguous-original-or-sibling-path | 3 / 3 | 59 | 1252 | 9.44 |
| a | download-otherOwner | 1 / 1 / 0 | 0 | 1 | ambiguous-original-or-sibling-path | 5 / 5 | 59 | 1231 | 8.17 |
| a | indexeddb-omission | 1 / 1 / 1 | 1 | 1 | outside-r4-selection | 4 / 2 | 59 | 1270 | 6.79 |
| a | indexeddb-normal | 1 / 1 / 0 | 1 | 1 | outside-r4-selection | 4 / 2 | 60 | 1275 | 6.54 |
| a | indexeddb-automatic | 0 / 0 / 0 | 0 | 0 | delivery-already-present-in-common-workflow | 3 / 0 | 60 | 1260 | 6.25 |
| a | indexeddb-wrongBytes | 1 / 0 / 0 | 1 | 0 | consumption-content-or-timing-mismatch | 4 / 2 | 63 | 1248 | 6.53 |
| a | indexeddb-siblingDrift | 1 / 0 / 0 | 1 | 0 | sibling-destination-content-changed | 4 / 2 | 63 | 1271 | 6.60 |
| a | indexeddb-delayed | 1 / 0 / 0 | 1 | 0 | consumption-content-or-timing-mismatch | 4 / 2 | 60 | 1263 | 6.24 |
| a | indexeddb-aa | 0 / 0 / 0 | 0 | 0 | wrong-or-missing-public-action | 1 / 1 | 60 | 1323 | 7.26 |
| a | indexeddb-collision | 1 / 1 / 1 | 0 | 1 | ambiguous-original-or-sibling-path | 3 / 3 | 60 | 1246 | 6.53 |
| a | indexeddb-otherOwner | 1 / 1 / 0 | 0 | 1 | ambiguous-original-or-sibling-path | 5 / 5 | 59 | 1277 | 7.68 |
| b | download-omission | 1 / 1 / 1 | 1 | 1 | outside-r4-selection | 4 / 2 | 63 | 1225 | 8.33 |
| b | download-normal | 1 / 1 / 0 | 1 | 1 | outside-r4-selection | 4 / 2 | 59 | 1230 | 8.35 |
| b | download-automatic | 0 / 0 / 0 | 0 | 0 | delivery-already-present-in-common-workflow | 3 / 0 | 59 | 1240 | 9.21 |
| b | download-wrongBytes | 1 / 0 / 0 | 1 | 0 | consumption-content-or-timing-mismatch | 4 / 2 | 59 | 1229 | 7.77 |
| b | download-siblingDrift | 1 / 0 / 0 | 1 | 0 | sibling-destination-content-changed | 4 / 2 | 59 | 1230 | 7.92 |
| b | download-delayed | 1 / 0 / 0 | 1 | 0 | consumption-content-or-timing-mismatch | 4 / 2 | 59 | 1227 | 8.37 |
| b | download-aa | 0 / 0 / 0 | 0 | 0 | wrong-or-missing-public-action | 1 / 1 | 59 | 1224 | 7.54 |
| b | download-collision | 1 / 1 / 1 | 0 | 1 | ambiguous-original-or-sibling-path | 3 / 3 | 59 | 1219 | 7.62 |
| b | download-otherOwner | 1 / 1 / 0 | 0 | 1 | ambiguous-original-or-sibling-path | 5 / 5 | 59 | 1258 | 8.44 |
| b | indexeddb-omission | 1 / 1 / 1 | 1 | 1 | outside-r4-selection | 4 / 2 | 59 | 1271 | 7.23 |
| b | indexeddb-normal | 1 / 1 / 0 | 1 | 1 | outside-r4-selection | 4 / 2 | 59 | 1271 | 7.05 |
| b | indexeddb-automatic | 0 / 0 / 0 | 0 | 0 | delivery-already-present-in-common-workflow | 3 / 0 | 59 | 1278 | 6.85 |
| b | indexeddb-wrongBytes | 1 / 0 / 0 | 1 | 0 | consumption-content-or-timing-mismatch | 4 / 2 | 60 | 1281 | 6.67 |
| b | indexeddb-siblingDrift | 1 / 0 / 0 | 1 | 0 | sibling-destination-content-changed | 4 / 2 | 60 | 1266 | 6.59 |
| b | indexeddb-delayed | 1 / 0 / 0 | 1 | 0 | consumption-content-or-timing-mismatch | 4 / 2 | 63 | 1256 | 6.73 |
| b | indexeddb-aa | 0 / 0 / 0 | 0 | 0 | wrong-or-missing-public-action | 1 / 1 | 60 | 1243 | 6.46 |
| b | indexeddb-collision | 1 / 1 / 1 | 0 | 1 | ambiguous-original-or-sibling-path | 3 / 3 | 59 | 1260 | 6.67 |
| b | indexeddb-otherOwner | 1 / 1 / 0 | 0 | 1 | ambiguous-original-or-sibling-path | 5 / 5 | 59 | 1277 | 6.70 |
