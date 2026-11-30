# Candidate path scheduling on Windows

R4 bf4010cbd2e2352be84d0b52c4109aa41fa093e5 and R10 b318fbf1c60bfc7c6d38e1c48ec91839fcc96eaa were run as archived, uninstrumented CLI programs against identical local bytes. The historical and new captures have separate denominators. Each fresh collection contains 15 controlled workloads in actual Chromium. The two collections are repeats of the same 15 workloads. The named-property owner cases were first scored after the implementation commit.

## Ranking and review costs

Each row gives R4 → R10. The last rank in an evidence tie determines conservative MRR. Unranked targets contribute zero. Negative review counts include all visible entries. Mixed review counts include every entry outside the preregistered positive labels, including later unlabelled cohorts.

| Collection and window | Positive targets | Hit@3 | Hit@10 | Conservative Hit@3 / Hit@10 | Conservative MRR | Negative reviews @3 / @10 | Mixed reviews @3 / @10 |
|---|---:|---:|---:|---|---:|---|---|
| primary r3to8 | 30 | 13 → 13 | 14 → 14 | 13/14 → 13/14 | 0.322 → 0.322 | 18/23 → 18/23 | 0/0 → 0/0 |
| primary r9prefix | 5 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 15/15 → 15/15 | 3/3 → 3/3 |
| primary r9full | 5 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 0/0 → 0/0 | 0/0 → 0/0 |
| primary fresh | 8 | 3 → 8 | 3 → 8 | 3/3 → 8/8 | 0.375 → 0.875 | 0/0 → 9/12 | 0/0 → 2/2 |
| primary heldout | 3 | 1 → 3 | 1 → 3 | 1/1 → 3/3 | 0.333 → 1.000 | 0/0 → 3/4 | 0/0 → 2/2 |
| primary overall | 48 | 16 → 21 | 17 → 22 | 16/17 → 21/22 | 0.264 → 0.347 | 33/38 → 42/50 | 3/3 → 5/5 |
| repeat r3to8 | 30 | 13 → 13 | 14 → 14 | 13/14 → 13/14 | 0.322 → 0.322 | 18/23 → 18/23 | 0/0 → 0/0 |
| repeat r9prefix | 5 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 15/15 → 15/15 | 3/3 → 3/3 |
| repeat r9full | 5 | 0 → 0 | 0 → 0 | 0/0 → 0/0 | 0.000 → 0.000 | 0/0 → 0/0 | 0/0 → 0/0 |
| repeat fresh | 8 | 3 → 8 | 3 → 8 | 3/3 → 8/8 | 0.375 → 0.875 | 0/0 → 9/12 | 0/0 → 2/2 |
| repeat heldout | 3 | 1 → 3 | 1 → 3 | 1/1 → 3/3 | 0.333 → 1.000 | 0/0 → 3/4 | 0/0 → 2/2 |
| repeat overall | 48 | 16 → 21 | 17 → 22 | 16/17 → 21/22 | 0.264 → 0.347 | 33/38 → 42/50 | 3/3 → 5/5 |

Both R9 horizons use the same 17 underlying workloads per collection. Historical + fresh totals describe evaluated target/window occurrences. They do not represent additional independent cases. The historical references in R5–R9 retain their own opt-in ranking results in the R9 archive. The comparison here reruns R4 and the isolated R10 fix.

## Short-path regression

In the original 133-node fixture the forward prefix examines 32 edges. With 96 charged reverse edges left, R4 decodes 97. If the 130-incoming-edge node is first, it consumes the interval and the one-edge target remains incomplete. Reversing the input lets the target through. R10 reads and charges 96 reverse edges in either order. One slot reaches the one-edge target and the other 95 go to the high-degree object, whose result remains incomplete.

The live reverse searches retain their own incoming cursor and BFS queue. A single visited incoming edge ends a turn. A canonical full-width snapshot ID decides only partial-round ordering. Forward search, candidate selection, score, weak-edge exclusion, supported data slots, depth limit, node limit and the global 200,000-edge limit use the R4 implementation. The result map preserves the caller’s order.

## New cases

Ranks are for the first-mounted, independently identified objects in label order. Parentheses give the conservative tie-end rank. A and B denote independent captures. Review counts include every non-target row visible at each cutoff. A bounded search that ends before furnishing a literal witness is distinguished from a returned literal route whose edge kinds the ranker cannot verify.

| Case | Split and mode | Truth | A ranks R4 → R10 | B ranks R4 → R10 | A reviews @3 / @10 | B reviews @3 / @10 |
|---|---|---|---|---|---|---|
| D0 | development evict | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| D1 | development keep | positive | 1 → 1 | 1 → 1 | 2/3 → 2/3 | 2/3 → 2/3 |
| D2 | development keep | positive | 1 → 1 | 1 → 1 | 2/3 → 2/3 | 2/3 → 2/3 |
| D3 | development keep | positive | search-incomplete/edge-limit → 1 | search-incomplete/edge-limit → 1 | 0/0 → 2/3 | 0/0 → 2/3 |
| D4 | development warm | normal | search-incomplete/edge-limit → 1 | search-incomplete/edge-limit → 1 | 0/0 → 3/4 | 0/0 → 3/4 |
| D5 | development release | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| D6 | development weak | normal | search-incomplete/edge-limit → search-incomplete/edge-limit | search-incomplete/edge-limit → search-incomplete/edge-limit | 0/0 → 3/4 | 0/0 → 3/4 |
| D7 | development twins | positive, positive | search-incomplete/edge-limit, search-incomplete/edge-limit → 1 (2), 2 (2) | search-incomplete/edge-limit, search-incomplete/edge-limit → 1 (2), 2 (2) | 0/0 → 1/5 | 0/0 → 1/5 |
| H0 | held-out evict | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| H1 | held-out keep | positive | 1 → 1 | 1 → 1 | 2/3 → 2/3 | 2/3 → 2/3 |
| H2 | held-out keep | positive | search-incomplete/edge-limit → 1 | search-incomplete/edge-limit → 1 | 0/0 → 2/3 | 0/0 → 2/3 |
| H3 | held-out mixed | positive, normal | search-incomplete/edge-limit, search-incomplete/edge-limit → 1, search-incomplete/edge-limit | search-incomplete/edge-limit, search-incomplete/edge-limit → 1, search-incomplete/edge-limit | 0/0 → 2/2 | 0/0 → 2/2 |
| H4 | held-out outside | normal | search-incomplete/edge-limit → search-incomplete/edge-limit | search-incomplete/edge-limit → search-incomplete/edge-limit | 0/0 → 0/0 | 0/0 → 0/0 |
| H5 | held-out evict | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| H6 | held-out warm | normal | search-incomplete/edge-limit → 1 | search-incomplete/edge-limit → 1 | 0/0 → 3/4 | 0/0 → 3/4 |

D4 and H6 are normal unsaturated caches. D6 adds ordinary strong array slots to WeakRef wrapper objects. The independent referent stays outside the ranking. H3 retains a normal sibling through an independent owner. All bystanders and additional cohorts remain visible. The direct and named-owner complete-release and saturated eviction controls really removed the first target. No additional application evidence or object lifetime verdict was supplied.

## Historical cases

The two original capture manifests are verified before and after each pair of stock runs. Positive and normal object IDs, nominal and conservative ranks, omissions, process exit codes, resource use, exact stop reasons, input hashes and full visible object order are in results.json.

| Original set and window | Case | Truth | A ranks R4 → R10 | B ranks R4 → R10 | A reviews @3 / @10 | B reviews @3 / @10 |
|---|---|---|---|---|---|---|
| quality-v1 original | A01 | positive | 1 → 1 | 1 → 1 | 2/3 → 2/3 | 2/3 → 2/3 |
| quality-v1 original | A02 | positive | 2 → 2 | 2 → 2 | 2/4 → 2/4 | 2/4 → 2/4 |
| quality-v1 original | A03 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| quality-v1 original | A04 | normal | 1 → 1 | 1 → 1 | 3/4 → 3/4 | 3/4 → 3/4 |
| quality-v1 original | B01 | positive | 2 → 2 | 2 → 2 | 2/4 → 2/4 | 2/4 → 2/4 |
| quality-v1 original | B02 | positive | 2 → 2 | 2 → 2 | 2/4 → 2/4 | 2/4 → 2/4 |
| quality-v1 original | B03 | positive | 5 (6) → 5 (6) | 5 (6) → 5 (6) | 3/7 → 3/7 | 3/7 → 3/7 |
| quality-v1 original | B04 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| quality-v1 original | B05 | normal | 2 → 2 | 2 → 2 | 3/5 → 3/5 | 3/5 → 3/5 |
| quality-v1 original | B06 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| quality-v1 original | C01 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| quality-v1 original | C02 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| quality-v1 original | C03 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| quality-v1 original | C04 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| browser-witness original | C01 | positive | 1 → 1 | 1 → 1 | 2/3 → 2/3 | 2/3 → 2/3 |
| browser-witness original | C02 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| browser-witness original | C03 | positive | 1 → 1 | 1 → 1 | 2/3 → 2/3 | 2/3 → 2/3 |
| browser-witness original | C04 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| browser-witness original | D01 | positive | 1 → 1 | 1 → 1 | 2/3 → 2/3 | 2/3 → 2/3 |
| browser-witness original | D02 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| browser-witness original | D03 | positive | 1 → 1 | 1 → 1 | 2/3 → 2/3 | 2/3 → 2/3 |
| browser-witness original | D04 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| browser-witness original | D05 | normal | followup-path-not-observed → followup-path-not-observed | followup-path-not-observed → followup-path-not-observed | 3/3 → 3/3 | 3/3 → 3/3 |
| browser-witness original | D06 | normal | holder-growth-not-sustained → holder-growth-not-sustained | holder-growth-not-sustained → holder-growth-not-sustained | 0/0 → 0/0 | 0/0 → 0/0 |
| browser-witness original | H01 | positive | 1 → 1 | 1 → 1 | 2/3 → 2/3 | 2/3 → 2/3 |
| browser-witness original | H02 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| review-primary original | F01 | normal | followup-path-not-observed → followup-path-not-observed | followup-path-not-observed → followup-path-not-observed | 3/3 → 3/3 | 3/3 → 3/3 |
| review-primary original | F02 | normal | 1 → 1 | 1 → 1 | 3/4 → 3/4 | 3/4 → 3/4 |
| review-primary original | P01 | positive, positive | 2 (2), 1 (2) → 2 (2), 1 (2) | 2 (2), 1 (2) → 2 (2), 1 (2) | 1/5 → 1/5 | 1/5 → 1/5 |
| review-primary original | P02 | positive, positive | 2 (2), 1 (2) → 2 (2), 1 (2) | 2 (2), 1 (2) → 2 (2), 1 (2) | 1/5 → 1/5 | 1/5 → 1/5 |
| review-primary original | N01 | normal | followup-path-not-observed → followup-path-not-observed | followup-path-not-observed → followup-path-not-observed | 0/0 → 0/0 | 0/0 → 0/0 |
| review-primary original | N02 | normal | holder-growth-not-sustained → holder-growth-not-sustained | holder-growth-not-sustained → holder-growth-not-sustained | 0/0 → 0/0 | 0/0 → 0/0 |
| review-primary original | N03 | normal | 1 → 1 | 1 → 1 | 3/4 → 3/4 | 3/4 → 3/4 |
| review-primary original | J01 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| review-primary original | J02 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| dispatch-primary original | H01 | positive, positive | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| dispatch-primary original | H02 | normal, positive | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| dispatch-primary original | H03 | normal, normal | absent-at-followup, absent-at-followup → absent-at-followup, absent-at-followup | absent-at-followup, absent-at-followup → absent-at-followup, absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| dispatch-primary original | H04 | normal, normal | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| dispatch-primary original | H05 | normal, normal | absent-at-followup, absent-at-followup → absent-at-followup, absent-at-followup | absent-at-followup, absent-at-followup → absent-at-followup, absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| dispatch-primary original | H06 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| dispatch-primary original | X01 | normal, positive | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| dispatch-primary original | X02 | normal, normal | absent-at-followup, absent-at-followup → absent-at-followup, absent-at-followup | absent-at-followup, absent-at-followup → absent-at-followup, absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| dispatch-primary original | X03 | normal, normal | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | D01 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | D02 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | D03 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | D04 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | L01 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | L02 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | L03 | positive, normal | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | L04 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | L05 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | L06 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | L07 | normal, normal | literal-path-unsupported, absent-at-followup → literal-path-unsupported, absent-at-followup | literal-path-unsupported, absent-at-followup → literal-path-unsupported, absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | L08 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | L09 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r7-primary original | L10 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r8-primary original | A1 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r8-primary original | A2 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r8-primary original | A3 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r8-primary original | A4 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r8-primary original | V1 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r8-primary original | V2 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r8-primary original | V3 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r8-primary original | V4 | normal, positive | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r8-primary original | V5 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary prefix | Q1 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary prefix | Q2 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary prefix | Q3 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary prefix | Q4 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary prefix | Q5 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary prefix | Q6 | normal, positive | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary prefix | Q7 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary prefix | B1 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 3/3 → 3/3 | 3/3 → 3/3 |
| r9-primary prefix | B2 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 3/3 → 3/3 | 3/3 → 3/3 |
| r9-primary prefix | B3 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 3/3 → 3/3 | 3/3 → 3/3 |
| r9-primary prefix | B4 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 3/3 → 3/3 | 3/3 → 3/3 |
| r9-primary prefix | B5 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 3/3 → 3/3 | 3/3 → 3/3 |
| r9-primary prefix | B6 | normal, positive | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | literal-path-unsupported, literal-path-unsupported → literal-path-unsupported, literal-path-unsupported | 3/3 → 3/3 | 3/3 → 3/3 |
| r9-primary prefix | B7 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 3/3 → 3/3 | 3/3 → 3/3 |
| r9-primary prefix | E1 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary prefix | E2 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary prefix | E3 | normal, positive | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | Q1 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | Q2 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | Q3 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | Q4 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | Q5 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | Q6 | normal, positive | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | Q7 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | B1 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | B2 | positive | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | B3 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | B4 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | B5 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | B6 | normal, positive | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | B7 | normal | literal-path-unsupported → literal-path-unsupported | literal-path-unsupported → literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | E1 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | E2 | normal | absent-at-followup → absent-at-followup | absent-at-followup → absent-at-followup | 0/0 → 0/0 | 0/0 → 0/0 |
| r9-primary full | E3 | normal, positive | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | absent-at-followup, literal-path-unsupported → absent-at-followup, literal-path-unsupported | 0/0 → 0/0 | 0/0 → 0/0 |

## Order, work and runtime

The order probe instruments only a temporary archive import. It permutes the whole selected list and counts decoded incoming edges. The stock CLI supplies the headline rankings. The natural diagnostic must match its complete by-ID paths and rankings. Probes read acquisition labels only after both implementations have run. Counts by adjacency node may include that node when visited from another target.

| Acquisition | Method | Natural confirms stock | Stable paths and ranking across three orders | Stable visible ranking | Maximum decoded edges | Cases decoding over 200,000 |
|---|---|---:|---:|---:|---:|---:|
| r10-primary | r4 | 15/15 | 11/15 | 11/15 | 200001 | 10 |
| r10-primary | r10 | 15/15 | 15/15 | 15/15 | 200000 | 0 |
| r10-repeat | r4 | 15/15 | 11/15 | 11/15 | 200001 | 10 |
| r10-repeat | r10 | 15/15 | 15/15 | 15/15 | 200000 | 0 |

Serial timings use the stock CLI with alternating ABBA/BAAB order, four invocations per implementation and workload across the two captures. The median averages the middle two samples for even counts. P95 uses nearest rank. Peak RSS is for the worker process. The full-set timing distributions in JSON also include concurrent batch load. The edge counter covers scheduled path traversal, excluding heap validation, index construction, census and downstream checkpoint replay.

| Case | Wall median ms R4 → R10 | Wall p95 ms | Worker median ms | Peak RSS MiB | Charged edges, median |
|---|---:|---:|---:|---:|---:|
| D0 | 963 → 955.5 | 965 → 960 | 470.787 → 469.028 | 122.531 → 121.449 | 50082 → 50082 |
| D3 | 1410 → 1924 | 1422 → 1932 | 911.787 → 1427.213 | 209.453 → 226.395 | 200000 → 200000 |
| H2 | 1407.5 → 1929.5 | 1417 → 1989 | 911.623 → 1427.668 | 209.531 → 225.598 | 200000 → 200000 |

## Gate and limitations

Historical selection, historical hit preservation, per-control review deltas, conditional path losses, order checks, anomaly status and resource gates are recorded separately for each capture. The preregistered ranking gate was missed. Keep R4 as the accepted default ranking and retain R10 as an independent scheduler correction.

The operating point is one fixed global edge cap and at most 64 previously selected objects. Equal access to edge work cannot certify all high-degree objects, identify the expected business lifetime, recover objects omitted by sampling, or guarantee the best route through V8 native or opaque nodes. Partial witnesses keep their shortest-proof status. Anomaly assessment remained unknown. These controlled browser examples establish no unknown production leak.

The diagnostic explicitly replays the three registered orders on both fresh collections. Synthetic tests exercise zero headroom, more active objects than available slots, weak-only and disconnected graphs, exact decoding counts and the existing 2,100 independent distance comparisons. The compatibility check exercised unchanged help, incoming, standalone paths, zero-budget and invalid-epoch CLI output. Normal unranked candidates and pressure cases were also run without the ranking flag. Heap identity remains a caller declaration.

The tracked test suite on R4 passed 254/256 and on R10 passed 257/258. The remaining failure is the pre-existing missing scripts/rxjs-lineage-gc-control.mjs fixture. All test names and diagnostics are in results.json.

## Reproduction

Run from the R10 worktree in PowerShell with the original local history directories available. Every output path must be new. The two new manifests in this checkout identify the original bytes. To collect fresh identities, capture into a separate parent, then pass that parent and recapture as the final two scoring arguments.

~~~powershell
node --test test/candidate-paths.test.mjs test/fair-path-scheduling.test.mjs
node examples/fair-paths/probe.mjs
$out = "runs/recheck-r10"
New-Item -ItemType Directory -Path $out
foreach ($part in @("h3","h4","h5","h6","h7","h8","prefix","full","fresh","orders")) { node examples/fair-paths/evaluate.mjs "$out/eval-$part" $part runs }
node examples/fair-paths/qa.mjs "$out/qa-installed"
node examples/fair-paths/compat.mjs "$out/compat" "$out/eval-fresh"
node examples/fair-paths/verify-witness.mjs "$out/witness" runs "$out/eval-fresh"
node examples/fair-paths/latency.mjs "$out/latency" "$out/eval-fresh"
node examples/fair-paths/report.mjs $out "$out/report" runs
node src/cli.mjs candidates --rank-retention --series runs/r10-primary/H2/series.json --output runs/manual-case
~~~

The machine-readable file includes full per-target results for every case/window, every independently verified ranked path from the fresh captures, and the test, performance and compatibility measurements. Original CLI JSON, Markdown, invocation arguments, logs and raw heap snapshots remain in the local ignored runs directories.

## Output checks

primary historical window count 101, exact semantic JSON 101, exact Markdown 101, ranked positive 14, literal route returned but unsupported 26.
repeat historical window count 101, exact semantic JSON 101, exact Markdown 101, ranked positive 14, literal route returned but unsupported 26.

Unranked candidates used their original flags. JSON comparison removed only measured worker resources. Markdown was compared as raw bytes. D0, D1 and H0 are ordinary controls. D3 and H2 exercise exactly the corrected path behavior.

| Collection | Case | Same semantic JSON | Same Markdown |
|---|---|---|---|
| r10-primary | D0 | true | true |
| r10-primary | D1 | true | true |
| r10-primary | D3 | false | false |
| r10-primary | H0 | true | true |
| r10-primary | H2 | false | false |
| r10-repeat | D0 | true | true |
| r10-repeat | D1 | true | true |
| r10-repeat | D3 | false | false |
| r10-repeat | H0 | true | true |
| r10-repeat | H2 | false | false |

Independent flat-heap scans validated 108 ranked per-version witnesses against literal object slots, final-back owners, occupancy and every checkpoint for all 30 fresh case captures. Repeat and version observations overlap. These are verification counts, not extra evaluation targets.
