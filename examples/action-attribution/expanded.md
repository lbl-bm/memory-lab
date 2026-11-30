# R13 / R14 同一展开入口

每条原始转移、每个接收者判定，以及各个观测阶段的全部候选槽均在下表。同一条不明确的转移可包含两个不同接收者。所有 unknown 保留人工复核。

## A / S3 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 99875 | document input · ready #99879 · ref counts 0/0/0/0 · back-1 [callback #99879 #99879 internal.context → #99877, #99877 context.this → #99875]; back-2 [callback #99879 #99879 internal.context → #99877, #99877 context.this → #99875]; back-3 [callback #99879 #99879 internal.context → #99877, #99877 context.this → #99875]; followup-3 [callback #99879 #99879 internal.context → #99877, #99877 context.this → #99875] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 99895 | #side-events change · ready #99899 · ref counts 1/1/1/1 · back-1 [callback #99899 #99899 internal.context → #99897, #99897 context.this → #99895]; back-2 [callback #99899 #99899 internal.context → #99897, #99897 context.this → #99895]; back-3 [callback #99899 #99899 internal.context → #99897, #99897 context.this → #99895]; followup-3 [callback #99899 #99899 internal.context → #99897, #99897 context.this → #99895] |
| D0 | required | scoped-path-contrast /  | 99875 | T0 |


## A / S3 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 99875 | document input · ready #99879 · ref counts 0/0/0/0 · back-1 [callback #99879 #99879 internal.context → #99877, #99877 context.this → #99875]; back-2 [callback #99879 #99879 internal.context → #99877, #99877 context.this → #99875]; back-3 [callback #99879 #99879 internal.context → #99877, #99877 context.this → #99875]; followup-3 [callback #99879 #99879 internal.context → #99877, #99877 context.this → #99875] |
| T1 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 99895 | #side-events change · ready #99899 · ref counts 1/1/1/1 · back-1 [callback #99899 #99899 internal.context → #99897, #99897 context.this → #99895]; back-2 [callback #99899 #99899 internal.context → #99897, #99897 context.this → #99895]; back-3 [callback #99899 #99899 internal.context → #99897, #99897 context.this → #99895]; followup-3 [callback #99899 #99899 internal.context → #99897, #99897 context.this → #99895] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 99875 | T0 |


## A / T1 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 100897 | #transport keydown · ready #100899 · ref counts 0/0/0/0 · back-1 [callback #100899 #100899 internal.bound_this → #100897]; back-2 [callback #100899 #100899 internal.bound_this → #100897]; back-3 [callback #100899 #100899 internal.bound_this → #100897]; followup-3 [callback #100899 #100899 internal.bound_this → #100897] |
| D0 | required | scoped-path-contrast /  | 100897 | T0 |


## A / T1 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100897 | #transport keydown · ready #100899 · ref counts 0/0/0/0 · back-1 [callback #100899 #100899 internal.bound_this → #100897]; back-2 [callback #100899 #100899 internal.bound_this → #100897]; back-3 [callback #100899 #100899 internal.bound_this → #100897]; followup-3 [callback #100899 #100899 internal.bound_this → #100897] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100897 | T0 |


## A / C1 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas click · ready #157775 · ref counts 0/0/0/0 · back-1 [callback #157775 unmapped receiver]; back-2 [callback #157775 unmapped receiver]; back-3 [callback #157775 unmapped receiver]; followup-3 [callback #157775 unmapped receiver] |
| T1 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas mousemove · ready #157771 · ref counts 0/0/0/0 · back-1 [callback #157771 unmapped receiver]; back-2 [callback #157771 unmapped receiver]; back-3 [callback #157771 unmapped receiver]; followup-3 [callback #157771 unmapped receiver] |
| T2 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas mouseout · ready #157773 · ref counts 0/0/0/0 · back-1 [callback #157773 unmapped receiver]; back-2 [callback #157773 unmapped receiver]; back-3 [callback #157773 unmapped receiver]; followup-3 [callback #157773 unmapped receiver] |
| T3 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas touchmove · ready #157779 · ref counts 0/0/0/0 · back-1 [callback #157779 unmapped receiver]; back-2 [callback #157779 unmapped receiver]; back-3 [callback #157779 unmapped receiver]; followup-3 [callback #157779 unmapped receiver] |
| T4 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas touchstart · ready #157777 · ref counts 0/0/0/0 · back-1 [callback #157777 unmapped receiver]; back-2 [callback #157777 unmapped receiver]; back-3 [callback #157777 unmapped receiver]; followup-3 [callback #157777 unmapped receiver] |


## A / C1 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas click · ready #157775 · ref counts 0/0/0/0 · back-1 [callback #157775 unmapped receiver]; back-2 [callback #157775 unmapped receiver]; back-3 [callback #157775 unmapped receiver]; followup-3 [callback #157775 unmapped receiver] |
| T1 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas mousemove · ready #157771 · ref counts 0/0/0/0 · back-1 [callback #157771 unmapped receiver]; back-2 [callback #157771 unmapped receiver]; back-3 [callback #157771 unmapped receiver]; followup-3 [callback #157771 unmapped receiver] |
| T2 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas mouseout · ready #157773 · ref counts 0/0/0/0 · back-1 [callback #157773 unmapped receiver]; back-2 [callback #157773 unmapped receiver]; back-3 [callback #157773 unmapped receiver]; followup-3 [callback #157773 unmapped receiver] |
| T3 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas touchmove · ready #157779 · ref counts 0/0/0/0 · back-1 [callback #157779 unmapped receiver]; back-2 [callback #157779 unmapped receiver]; back-3 [callback #157779 unmapped receiver]; followup-3 [callback #157779 unmapped receiver] |
| T4 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas touchstart · ready #157777 · ref counts 0/0/0/0 · back-1 [callback #157777 unmapped receiver]; back-2 [callback #157777 unmapped receiver]; back-3 [callback #157777 unmapped receiver]; followup-3 [callback #157777 unmapped receiver] |


## A / F1 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 100275 | #entry-form submit · ready #100277 · ref counts 0/0/0/0 · back-1 [callback #100277 #100277 internal.bound_this → #100275]; back-2 [callback #100277 #100277 internal.bound_this → #100275]; back-3 [callback #100277 #100277 internal.bound_this → #100275]; followup-3 [callback #100277 #100277 internal.bound_this → #100275] |
| D0 | required | scoped-path-contrast /  | 100275 | T0 |


## A / F1 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100275 | #entry-form submit · ready #100277 · ref counts 0/0/0/0 · back-1 [callback #100277 #100277 internal.bound_this → #100275]; back-2 [callback #100277 #100277 internal.bound_this → #100275]; back-3 [callback #100277 #100277 internal.bound_this → #100275]; followup-3 [callback #100277 #100277 internal.bound_this → #100275] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100275 | T0 |


## A / F2 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #entry-form submit · ready #100273 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## A / F2 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | audited | locally-released / ready-membership-absent-in-both-complete-scopes | unmapped | #entry-form submit · ready #100273 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## A / F3 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / another-scoped-consumer-persists | 100283 | #entry-form submit · ready #100285 · ref counts 0/0/0/0 · back-1 [callback #100285 #100285 internal.bound_this → #100283]; back-2 [callback #100285 #100285 internal.bound_this → #100283]; back-3 [callback #100285 #100285 internal.bound_this → #100283]; followup-3 [callback #100285 #100285 internal.bound_this → #100283] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 100291 | #entry-form submit · ready #100293 · ref counts 1/1/1/1 · back-1 [callback #100293 #100293 internal.bound_this → #100291]; back-2 [callback #100293 #100293 internal.bound_this → #100291]; back-3 [callback #100293 #100293 internal.bound_this → #100291]; followup-3 [callback #100293 #100293 internal.bound_this → #100291] |
| D0 | required | unknown / another-scoped-consumer-persists | 100283 | T0 |
| D1 | required | unknown / reference-membership-remains-or-rebound | 100291 | T1 |


## A / F3 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100283 | #entry-form submit · ready #100285 · ref counts 0/0/0/0 · back-1 [callback #100285 #100285 internal.bound_this → #100283]; back-2 [callback #100285 #100285 internal.bound_this → #100283]; back-3 [callback #100285 #100285 internal.bound_this → #100283]; followup-3 [callback #100285 #100285 internal.bound_this → #100283] |
| T1 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 100291 | #entry-form submit · ready #100293 · ref counts 1/1/1/1 · back-1 [callback #100293 #100293 internal.bound_this → #100291]; back-2 [callback #100293 #100293 internal.bound_this → #100291]; back-3 [callback #100293 #100293 internal.bound_this → #100291]; followup-3 [callback #100293 #100293 internal.bound_this → #100291] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100283 | T0 |
| D1 | audited | unaffected-current-member / all-observed-receiver-paths-independent-of-action | 100291 | T1 |


## A / F4 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-callback-rebound | 100271 | #entry-form submit · ready #100273 · ref counts 1/1/1/1 · back-1 [callback #127115 #127115 internal.bound_this → #100271]; back-2 [callback #127115 #127115 internal.bound_this → #100271]; back-3 [callback #127115 #127115 internal.bound_this → #100271]; followup-3 [callback #127115 #127115 internal.bound_this → #100271] |
| D0 | required | unknown / usual-callback-rebound | 100271 | T0 |


## A / F4 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-callback-rebound | 100271 | #entry-form submit · ready #100273 · ref counts 1/1/1/1 · back-1 [callback #127115 #127115 internal.bound_this → #100271]; back-2 [callback #127115 #127115 internal.bound_this → #100271]; back-3 [callback #127115 #127115 internal.bound_this → #100271]; followup-3 [callback #127115 #127115 internal.bound_this → #100271] |
| D0 | required | unknown / usual-callback-rebound | 100271 | T0 |


## A / F5 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / once-registration-continuity-unobservable | 100273 | #entry-form submit · ready #100275 · ref counts 0/0/0/0 · back-1 [callback #100275 #100275 internal.bound_this → #100273]; back-2 [callback #100275 #100275 internal.bound_this → #100273]; back-3 [callback #100275 #100275 internal.bound_this → #100273]; followup-3 [callback #100275 #100275 internal.bound_this → #100273] |
| D0 | required | unknown / once-registration-continuity-unobservable | 100273 | T0 |


## A / F5 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / once-registration-continuity-unobservable | 100273 | #entry-form submit · ready #100275 · ref counts 0/0/0/0 · back-1 [callback #100275 #100275 internal.bound_this → #100273]; back-2 [callback #100275 #100275 internal.bound_this → #100273]; back-3 [callback #100275 #100275 internal.bound_this → #100273]; followup-3 [callback #100275 #100275 internal.bound_this → #100273] |
| D0 | required | unknown / once-registration-continuity-unobservable | 100273 | T0 |


## A / F6 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| P0 | required | unknown / wrong-or-missing-public-action | unmapped | pair evidence |


## A / F6 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| P0 | required | unknown / wrong-or-missing-public-action | unmapped | pair evidence |


## A / M1 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 100521 | #player volumechange · ready #100523 · ref counts 0/0/0/0 · back-1 [callback #100523 #100523 internal.bound_this → #100521]; back-2 [callback #100523 #100523 internal.bound_this → #100521]; back-3 [callback #100523 #100523 internal.bound_this → #100521]; followup-3 [callback #100523 #100523 internal.bound_this → #100521] |
| D0 | required | scoped-path-contrast /  | 100521 | T0 |


## A / M1 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100521 | #player volumechange · ready #100523 · ref counts 0/0/0/0 · back-1 [callback #100523 #100523 internal.bound_this → #100521]; back-2 [callback #100523 #100523 internal.bound_this → #100521]; back-3 [callback #100523 #100523 internal.bound_this → #100521]; followup-3 [callback #100523 #100523 internal.bound_this → #100521] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100521 | T0 |


## A / M2 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #player volumechange · ready #100541 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## A / M2 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | audited | locally-released / ready-membership-absent-in-both-complete-scopes | unmapped | #player volumechange · ready #100541 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## A / M3 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / another-scoped-consumer-persists | 100549 | #player volumechange · ready #100551 · ref counts 0/0/0/0 · back-1 [callback #100551 #100551 internal.bound_this → #100549]; back-2 [callback #100551 #100551 internal.bound_this → #100549]; back-3 [callback #100551 #100551 internal.bound_this → #100549]; followup-3 [callback #100551 #100551 internal.bound_this → #100549] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 100557 | #player volumechange · ready #100559 · ref counts 1/1/1/1 · back-1 [callback #100559 #100559 internal.bound_this → #100557]; back-2 [callback #100559 #100559 internal.bound_this → #100557]; back-3 [callback #100559 #100559 internal.bound_this → #100557]; followup-3 [callback #100559 #100559 internal.bound_this → #100557] |
| D0 | required | unknown / another-scoped-consumer-persists | 100549 | T0 |
| D1 | required | unknown / reference-membership-remains-or-rebound | 100557 | T1 |


## A / M3 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100549 | #player volumechange · ready #100551 · ref counts 0/0/0/0 · back-1 [callback #100551 #100551 internal.bound_this → #100549]; back-2 [callback #100551 #100551 internal.bound_this → #100549]; back-3 [callback #100551 #100551 internal.bound_this → #100549]; followup-3 [callback #100551 #100551 internal.bound_this → #100549] |
| T1 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 100557 | #player volumechange · ready #100559 · ref counts 1/1/1/1 · back-1 [callback #100559 #100559 internal.bound_this → #100557]; back-2 [callback #100559 #100559 internal.bound_this → #100557]; back-3 [callback #100559 #100559 internal.bound_this → #100557]; followup-3 [callback #100559 #100559 internal.bound_this → #100557] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100549 | T0 |
| D1 | audited | unaffected-current-member / all-observed-receiver-paths-independent-of-action | 100557 | T1 |


## A / N1 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 100333 | #disclosure toggle · ready #100335 · ref counts 0/0/0/0 · back-1 [callback #100335 #100335 internal.bound_this → #100333]; back-2 [callback #100335 #100335 internal.bound_this → #100333]; back-3 [callback #100335 #100335 internal.bound_this → #100333]; followup-3 [callback #100335 #100335 internal.bound_this → #100333] |
| D0 | required | scoped-path-contrast /  | 100333 | T0 |


## A / N1 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100333 | #disclosure toggle · ready #100335 · ref counts 0/0/0/0 · back-1 [callback #100335 #100335 internal.bound_this → #100333]; back-2 [callback #100335 #100335 internal.bound_this → #100333]; back-3 [callback #100335 #100335 internal.bound_this → #100333]; followup-3 [callback #100335 #100335 internal.bound_this → #100333] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100333 | T0 |


## A / N2 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #disclosure toggle · ready #100343 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## A / N2 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | audited | locally-released / ready-membership-absent-in-both-complete-scopes | unmapped | #disclosure toggle · ready #100343 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## A / N3 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / another-scoped-consumer-persists | 100357 | #disclosure toggle · ready #100359 · ref counts 0/0/0/0 · back-1 [callback #100359 #100359 internal.bound_this → #100357]; back-2 [callback #100359 #100359 internal.bound_this → #100357]; back-3 [callback #100359 #100359 internal.bound_this → #100357]; followup-3 [callback #100359 #100359 internal.bound_this → #100357] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 100365 | #disclosure toggle · ready #100367 · ref counts 1/1/1/1 · back-1 [callback #100367 #100367 internal.bound_this → #100365]; back-2 [callback #100367 #100367 internal.bound_this → #100365]; back-3 [callback #100367 #100367 internal.bound_this → #100365]; followup-3 [callback #100367 #100367 internal.bound_this → #100365] |
| D0 | required | unknown / another-scoped-consumer-persists | 100357 | T0 |
| D1 | required | unknown / reference-membership-remains-or-rebound | 100365 | T1 |


## A / N3 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100357 | #disclosure toggle · ready #100359 · ref counts 0/0/0/0 · back-1 [callback #100359 #100359 internal.bound_this → #100357]; back-2 [callback #100359 #100359 internal.bound_this → #100357]; back-3 [callback #100359 #100359 internal.bound_this → #100357]; followup-3 [callback #100359 #100359 internal.bound_this → #100357] |
| T1 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 100365 | #disclosure toggle · ready #100367 · ref counts 1/1/1/1 · back-1 [callback #100367 #100367 internal.bound_this → #100365]; back-2 [callback #100367 #100367 internal.bound_this → #100365]; back-3 [callback #100367 #100367 internal.bound_this → #100365]; followup-3 [callback #100367 #100367 internal.bound_this → #100365] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100357 | T0 |
| D1 | audited | unaffected-current-member / all-observed-receiver-paths-independent-of-action | 100365 | T1 |


## A / N4 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / reference-membership-remains-or-rebound | 100349 | #disclosure toggle · ready #100351 · ref counts 1/1/1/1 · back-1 [callback #100351 #100351 internal.bound_this → #100349]; back-2 [callback #100351 #100351 internal.bound_this → #100349]; back-3 [callback #100351 #100351 internal.bound_this → #100349]; followup-3 [callback #100351 #100351 internal.bound_this → #100349] |
| T1 | required | unknown / another-scoped-consumer-persists | 100341 | #disclosure toggle · ready #100343 · ref counts 0/0/0/0 · back-1 [callback #100343 #100343 internal.bound_this → #100341]; back-2 [callback #100343 #100343 internal.bound_this → #100341]; back-3 [callback #100343 #100343 internal.bound_this → #100341]; followup-3 [callback #100343 #100343 internal.bound_this → #100341] |
| D0 | required | unknown / reference-membership-remains-or-rebound | 100349 | T0 |
| D1 | required | unknown / another-scoped-consumer-persists | 100341 | T1 |


## A / N4 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 100349 | #disclosure toggle · ready #100351 · ref counts 1/1/1/1 · back-1 [callback #100351 #100351 internal.bound_this → #100349]; back-2 [callback #100351 #100351 internal.bound_this → #100349]; back-3 [callback #100351 #100351 internal.bound_this → #100349]; followup-3 [callback #100351 #100351 internal.bound_this → #100349] |
| T1 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100341 | #disclosure toggle · ready #100343 · ref counts 0/0/0/0 · back-1 [callback #100343 #100343 internal.bound_this → #100341]; back-2 [callback #100343 #100343 internal.bound_this → #100341]; back-3 [callback #100343 #100343 internal.bound_this → #100341]; followup-3 [callback #100343 #100343 internal.bound_this → #100341] |
| D0 | audited | unaffected-current-member / all-observed-receiver-paths-independent-of-action | 100349 | T0 |
| D1 | required | attributed / all-receiver-paths-bound-to-action | 100341 | T1 |


## A / N5 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / ambiguous-ready-membership | 100333, 100341 | #disclosure toggle · ready #100335 · ref counts 1/1/1/1 · back-1 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; back-2 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; back-3 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; followup-3 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341] |
| T1 | required | unknown / ambiguous-ready-membership | 100333, 100341 | #disclosure toggle · ready #100335 · ref counts 1/1/1/1 · back-1 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; back-2 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; back-3 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; followup-3 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341] |
| D0 | required | unknown / ambiguous-ready-membership | 100333, 100341 | T0, T1 |


## A / N5 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / ambiguous-ready-membership | 100333, 100341 | #disclosure toggle · ready #100335 · ref counts 1/1/1/1 · back-1 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; back-2 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; back-3 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; followup-3 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341] |
| T1 | required | unknown / ambiguous-ready-membership | 100333, 100341 | #disclosure toggle · ready #100335 · ref counts 1/1/1/1 · back-1 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; back-2 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; back-3 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341]; followup-3 [callback #100335 #100335 internal.bound_this → #100333 / callback #100343 #100343 internal.bound_this → #100341] |
| D0 | required | unknown / ambiguous-ready-membership | 100333, 100341 | T0, T1 |


## A / N6 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-callback-rebound | 100329 | #disclosure toggle · ready #100331 · ref counts 1/1/1/1 · back-1 [callback #127273 #127273 internal.bound_this → #100329]; back-2 [callback #127273 #127273 internal.bound_this → #100329]; back-3 [callback #127273 #127273 internal.bound_this → #100329]; followup-3 [callback #127273 #127273 internal.bound_this → #100329] |
| D0 | required | unknown / usual-callback-rebound | 100329 | T0 |


## A / N6 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-callback-rebound | 100329 | #disclosure toggle · ready #100331 · ref counts 1/1/1/1 · back-1 [callback #127273 #127273 internal.bound_this → #100329]; back-2 [callback #127273 #127273 internal.bound_this → #100329]; back-3 [callback #127273 #127273 internal.bound_this → #100329]; followup-3 [callback #127273 #127273 internal.bound_this → #100329] |
| D0 | required | unknown / usual-callback-rebound | 100329 | T0 |


## A / N7 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / reference-membership-remains-or-rebound | 100385 | #disclosure toggle · ready #100387 · ref counts 1/1/1/1 · back-1 [callback #100387 #100387 internal.bound_this → #100385]; back-2 [callback #100387 #100387 internal.bound_this → #100385]; back-3 [callback #100387 #100387 internal.bound_this → #100385]; followup-3 [callback #100387 #100387 internal.bound_this → #100385] |
| T1 | required | unknown / another-scoped-consumer-persists | unmapped | #disclosure toggle · ready #100367 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |
| D0 | required | unknown / reference-membership-remains-or-rebound | 100385 | T0 |


## A / N7 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 100385 | #disclosure toggle · ready #100387 · ref counts 1/1/1/1 · back-1 [callback #100387 #100387 internal.bound_this → #100385]; back-2 [callback #100387 #100387 internal.bound_this → #100385]; back-3 [callback #100387 #100387 internal.bound_this → #100385]; followup-3 [callback #100387 #100387 internal.bound_this → #100385] |
| T1 | audited | locally-released / ready-membership-absent-in-both-complete-scopes | unmapped | #disclosure toggle · ready #100367 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |
| D0 | audited | unaffected-current-member / all-observed-receiver-paths-independent-of-action | 100385 | T0 |


## A / N8 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #disclosure toggle · ready #100335 · ref counts 0/0/0/0 · back-1 [callback #100335 unmapped receiver]; back-2 [callback #100335 unmapped receiver]; back-3 [callback #100335 unmapped receiver]; followup-3 [callback #100335 unmapped receiver] |


## A / N8 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #disclosure toggle · ready #100335 · ref counts 0/0/0/0 · back-1 [callback #100335 unmapped receiver]; back-2 [callback #100335 unmapped receiver]; back-3 [callback #100335 unmapped receiver]; followup-3 [callback #100335 unmapped receiver] |


## A / N9 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 100315 | #disclosure toggle · ready #100317 · ref counts 0/0/0/0 · back-1 [callback #100317 #100317 internal.bound_this → #100315]; back-2 [callback #100317 #100317 internal.bound_this → #100315]; back-3 [callback #100317 #100317 internal.bound_this → #100315]; followup-3 [callback #100317 #100317 internal.bound_this → #100315] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 100315 | #side-events click · ready #100319 · ref counts 1/1/1/1 · back-1 [callback #100319 #100319 internal.bound_this → #100315]; back-2 [callback #100319 #100319 internal.bound_this → #100315]; back-3 [callback #100319 #100319 internal.bound_this → #100315]; followup-3 [callback #100319 #100319 internal.bound_this → #100315] |
| D0 | required | unknown / another-observed-owner-live | 100315 | T0 |


## A / N9 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / action-attribution-ambiguous | 100315 | #disclosure toggle · ready #100317 · ref counts 0/0/0/0 · back-1 [callback #100317 #100317 internal.bound_this → #100315]; back-2 [callback #100317 #100317 internal.bound_this → #100315]; back-3 [callback #100317 #100317 internal.bound_this → #100315]; followup-3 [callback #100317 #100317 internal.bound_this → #100315] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 100315 | #side-events click · ready #100319 · ref counts 1/1/1/1 · back-1 [callback #100319 #100319 internal.bound_this → #100315]; back-2 [callback #100319 #100319 internal.bound_this → #100315]; back-3 [callback #100319 #100319 internal.bound_this → #100315]; followup-3 [callback #100319 #100319 internal.bound_this → #100315] |
| D0 | required | unknown / another-observed-owner-live | 100315 | T0 |


## B / S3 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 99883 | document input · ready #99887 · ref counts 0/0/0/0 · back-1 [callback #99887 #99887 internal.context → #99885, #99885 context.this → #99883]; back-2 [callback #99887 #99887 internal.context → #99885, #99885 context.this → #99883]; back-3 [callback #99887 #99887 internal.context → #99885, #99885 context.this → #99883]; followup-3 [callback #99887 #99887 internal.context → #99885, #99885 context.this → #99883] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 99903 | #side-events change · ready #99907 · ref counts 1/1/1/1 · back-1 [callback #99907 #99907 internal.context → #99905, #99905 context.this → #99903]; back-2 [callback #99907 #99907 internal.context → #99905, #99905 context.this → #99903]; back-3 [callback #99907 #99907 internal.context → #99905, #99905 context.this → #99903]; followup-3 [callback #99907 #99907 internal.context → #99905, #99905 context.this → #99903] |
| D0 | required | scoped-path-contrast /  | 99883 | T0 |


## B / S3 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 99883 | document input · ready #99887 · ref counts 0/0/0/0 · back-1 [callback #99887 #99887 internal.context → #99885, #99885 context.this → #99883]; back-2 [callback #99887 #99887 internal.context → #99885, #99885 context.this → #99883]; back-3 [callback #99887 #99887 internal.context → #99885, #99885 context.this → #99883]; followup-3 [callback #99887 #99887 internal.context → #99885, #99885 context.this → #99883] |
| T1 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 99903 | #side-events change · ready #99907 · ref counts 1/1/1/1 · back-1 [callback #99907 #99907 internal.context → #99905, #99905 context.this → #99903]; back-2 [callback #99907 #99907 internal.context → #99905, #99905 context.this → #99903]; back-3 [callback #99907 #99907 internal.context → #99905, #99905 context.this → #99903]; followup-3 [callback #99907 #99907 internal.context → #99905, #99905 context.this → #99903] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 99883 | T0 |


## B / T1 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 100895 | #transport keydown · ready #100897 · ref counts 0/0/0/0 · back-1 [callback #100897 #100897 internal.bound_this → #100895]; back-2 [callback #100897 #100897 internal.bound_this → #100895]; back-3 [callback #100897 #100897 internal.bound_this → #100895]; followup-3 [callback #100897 #100897 internal.bound_this → #100895] |
| D0 | required | scoped-path-contrast /  | 100895 | T0 |


## B / T1 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100895 | #transport keydown · ready #100897 · ref counts 0/0/0/0 · back-1 [callback #100897 #100897 internal.bound_this → #100895]; back-2 [callback #100897 #100897 internal.bound_this → #100895]; back-3 [callback #100897 #100897 internal.bound_this → #100895]; followup-3 [callback #100897 #100897 internal.bound_this → #100895] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100895 | T0 |


## B / C1 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas click · ready #144825 · ref counts 0/0/0/0 · back-1 [callback #144825 unmapped receiver]; back-2 [callback #144825 unmapped receiver]; back-3 [callback #144825 unmapped receiver]; followup-3 [callback #144825 unmapped receiver] |
| T1 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas mousemove · ready #152373 · ref counts 0/0/0/0 · back-1 [callback #152373 unmapped receiver]; back-2 [callback #152373 unmapped receiver]; back-3 [callback #152373 unmapped receiver]; followup-3 [callback #152373 unmapped receiver] |
| T2 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas mouseout · ready #144831 · ref counts 0/0/0/0 · back-1 [callback #144831 unmapped receiver]; back-2 [callback #144831 unmapped receiver]; back-3 [callback #144831 unmapped receiver]; followup-3 [callback #144831 unmapped receiver] |
| T3 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas touchmove · ready #152399 · ref counts 0/0/0/0 · back-1 [callback #152399 unmapped receiver]; back-2 [callback #152399 unmapped receiver]; back-3 [callback #152399 unmapped receiver]; followup-3 [callback #152399 unmapped receiver] |
| T4 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas touchstart · ready #152403 · ref counts 0/0/0/0 · back-1 [callback #152403 unmapped receiver]; back-2 [callback #152403 unmapped receiver]; back-3 [callback #152403 unmapped receiver]; followup-3 [callback #152403 unmapped receiver] |


## B / C1 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas click · ready #144825 · ref counts 0/0/0/0 · back-1 [callback #144825 unmapped receiver]; back-2 [callback #144825 unmapped receiver]; back-3 [callback #144825 unmapped receiver]; followup-3 [callback #144825 unmapped receiver] |
| T1 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas mousemove · ready #152373 · ref counts 0/0/0/0 · back-1 [callback #152373 unmapped receiver]; back-2 [callback #152373 unmapped receiver]; back-3 [callback #152373 unmapped receiver]; followup-3 [callback #152373 unmapped receiver] |
| T2 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas mouseout · ready #144831 · ref counts 0/0/0/0 · back-1 [callback #144831 unmapped receiver]; back-2 [callback #144831 unmapped receiver]; back-3 [callback #144831 unmapped receiver]; followup-3 [callback #144831 unmapped receiver] |
| T3 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas touchmove · ready #152399 · ref counts 0/0/0/0 · back-1 [callback #152399 unmapped receiver]; back-2 [callback #152399 unmapped receiver]; back-3 [callback #152399 unmapped receiver]; followup-3 [callback #152399 unmapped receiver] |
| T4 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #primary-canvas touchstart · ready #152403 · ref counts 0/0/0/0 · back-1 [callback #152403 unmapped receiver]; back-2 [callback #152403 unmapped receiver]; back-3 [callback #152403 unmapped receiver]; followup-3 [callback #152403 unmapped receiver] |


## B / F1 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 100271 | #entry-form submit · ready #100273 · ref counts 0/0/0/0 · back-1 [callback #100273 #100273 internal.bound_this → #100271]; back-2 [callback #100273 #100273 internal.bound_this → #100271]; back-3 [callback #100273 #100273 internal.bound_this → #100271]; followup-3 [callback #100273 #100273 internal.bound_this → #100271] |
| D0 | required | scoped-path-contrast /  | 100271 | T0 |


## B / F1 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100271 | #entry-form submit · ready #100273 · ref counts 0/0/0/0 · back-1 [callback #100273 #100273 internal.bound_this → #100271]; back-2 [callback #100273 #100273 internal.bound_this → #100271]; back-3 [callback #100273 #100273 internal.bound_this → #100271]; followup-3 [callback #100273 #100273 internal.bound_this → #100271] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100271 | T0 |


## B / F2 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #entry-form submit · ready #100277 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## B / F2 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | audited | locally-released / ready-membership-absent-in-both-complete-scopes | unmapped | #entry-form submit · ready #100277 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## B / F3 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / another-scoped-consumer-persists | 100291 | #entry-form submit · ready #100293 · ref counts 0/0/0/0 · back-1 [callback #100293 #100293 internal.bound_this → #100291]; back-2 [callback #100293 #100293 internal.bound_this → #100291]; back-3 [callback #100293 #100293 internal.bound_this → #100291]; followup-3 [callback #100293 #100293 internal.bound_this → #100291] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 100299 | #entry-form submit · ready #100301 · ref counts 1/1/1/1 · back-1 [callback #100301 #100301 internal.bound_this → #100299]; back-2 [callback #100301 #100301 internal.bound_this → #100299]; back-3 [callback #100301 #100301 internal.bound_this → #100299]; followup-3 [callback #100301 #100301 internal.bound_this → #100299] |
| D0 | required | unknown / another-scoped-consumer-persists | 100291 | T0 |
| D1 | required | unknown / reference-membership-remains-or-rebound | 100299 | T1 |


## B / F3 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100291 | #entry-form submit · ready #100293 · ref counts 0/0/0/0 · back-1 [callback #100293 #100293 internal.bound_this → #100291]; back-2 [callback #100293 #100293 internal.bound_this → #100291]; back-3 [callback #100293 #100293 internal.bound_this → #100291]; followup-3 [callback #100293 #100293 internal.bound_this → #100291] |
| T1 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 100299 | #entry-form submit · ready #100301 · ref counts 1/1/1/1 · back-1 [callback #100301 #100301 internal.bound_this → #100299]; back-2 [callback #100301 #100301 internal.bound_this → #100299]; back-3 [callback #100301 #100301 internal.bound_this → #100299]; followup-3 [callback #100301 #100301 internal.bound_this → #100299] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100291 | T0 |
| D1 | audited | unaffected-current-member / all-observed-receiver-paths-independent-of-action | 100299 | T1 |


## B / F4 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-callback-rebound | 100291 | #entry-form submit · ready #100293 · ref counts 1/1/1/1 · back-1 [callback #127113 #127113 internal.bound_this → #100291]; back-2 [callback #127113 #127113 internal.bound_this → #100291]; back-3 [callback #127113 #127113 internal.bound_this → #100291]; followup-3 [callback #127113 #127113 internal.bound_this → #100291] |
| D0 | required | unknown / usual-callback-rebound | 100291 | T0 |


## B / F4 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-callback-rebound | 100291 | #entry-form submit · ready #100293 · ref counts 1/1/1/1 · back-1 [callback #127113 #127113 internal.bound_this → #100291]; back-2 [callback #127113 #127113 internal.bound_this → #100291]; back-3 [callback #127113 #127113 internal.bound_this → #100291]; followup-3 [callback #127113 #127113 internal.bound_this → #100291] |
| D0 | required | unknown / usual-callback-rebound | 100291 | T0 |


## B / F5 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / once-registration-continuity-unobservable | 100269 | #entry-form submit · ready #100271 · ref counts 0/0/0/0 · back-1 [callback #100271 #100271 internal.bound_this → #100269]; back-2 [callback #100271 #100271 internal.bound_this → #100269]; back-3 [callback #100271 #100271 internal.bound_this → #100269]; followup-3 [callback #100271 #100271 internal.bound_this → #100269] |
| D0 | required | unknown / once-registration-continuity-unobservable | 100269 | T0 |


## B / F5 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / once-registration-continuity-unobservable | 100269 | #entry-form submit · ready #100271 · ref counts 0/0/0/0 · back-1 [callback #100271 #100271 internal.bound_this → #100269]; back-2 [callback #100271 #100271 internal.bound_this → #100269]; back-3 [callback #100271 #100271 internal.bound_this → #100269]; followup-3 [callback #100271 #100271 internal.bound_this → #100269] |
| D0 | required | unknown / once-registration-continuity-unobservable | 100269 | T0 |


## B / F6 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| P0 | required | unknown / wrong-or-missing-public-action | unmapped | pair evidence |


## B / F6 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| P0 | required | unknown / wrong-or-missing-public-action | unmapped | pair evidence |


## B / M1 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 100521 | #player volumechange · ready #100523 · ref counts 0/0/0/0 · back-1 [callback #100523 #100523 internal.bound_this → #100521]; back-2 [callback #100523 #100523 internal.bound_this → #100521]; back-3 [callback #100523 #100523 internal.bound_this → #100521]; followup-3 [callback #100523 #100523 internal.bound_this → #100521] |
| D0 | required | scoped-path-contrast /  | 100521 | T0 |


## B / M1 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100521 | #player volumechange · ready #100523 · ref counts 0/0/0/0 · back-1 [callback #100523 #100523 internal.bound_this → #100521]; back-2 [callback #100523 #100523 internal.bound_this → #100521]; back-3 [callback #100523 #100523 internal.bound_this → #100521]; followup-3 [callback #100523 #100523 internal.bound_this → #100521] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100521 | T0 |


## B / M2 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #player volumechange · ready #100523 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## B / M2 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | audited | locally-released / ready-membership-absent-in-both-complete-scopes | unmapped | #player volumechange · ready #100523 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## B / M3 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / another-scoped-consumer-persists | 100501 | #player volumechange · ready #100503 · ref counts 0/0/0/0 · back-1 [callback #100503 #100503 internal.bound_this → #100501]; back-2 [callback #100503 #100503 internal.bound_this → #100501]; back-3 [callback #100503 #100503 internal.bound_this → #100501]; followup-3 [callback #100503 #100503 internal.bound_this → #100501] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 100555 | #player volumechange · ready #100557 · ref counts 1/1/1/1 · back-1 [callback #100557 #100557 internal.bound_this → #100555]; back-2 [callback #100557 #100557 internal.bound_this → #100555]; back-3 [callback #100557 #100557 internal.bound_this → #100555]; followup-3 [callback #100557 #100557 internal.bound_this → #100555] |
| D0 | required | unknown / another-scoped-consumer-persists | 100501 | T0 |
| D1 | required | unknown / reference-membership-remains-or-rebound | 100555 | T1 |


## B / M3 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100501 | #player volumechange · ready #100503 · ref counts 0/0/0/0 · back-1 [callback #100503 #100503 internal.bound_this → #100501]; back-2 [callback #100503 #100503 internal.bound_this → #100501]; back-3 [callback #100503 #100503 internal.bound_this → #100501]; followup-3 [callback #100503 #100503 internal.bound_this → #100501] |
| T1 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 100555 | #player volumechange · ready #100557 · ref counts 1/1/1/1 · back-1 [callback #100557 #100557 internal.bound_this → #100555]; back-2 [callback #100557 #100557 internal.bound_this → #100555]; back-3 [callback #100557 #100557 internal.bound_this → #100555]; followup-3 [callback #100557 #100557 internal.bound_this → #100555] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100501 | T0 |
| D1 | audited | unaffected-current-member / all-observed-receiver-paths-independent-of-action | 100555 | T1 |


## B / N1 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 100317 | #disclosure toggle · ready #100319 · ref counts 0/0/0/0 · back-1 [callback #100319 #100319 internal.bound_this → #100317]; back-2 [callback #100319 #100319 internal.bound_this → #100317]; back-3 [callback #100319 #100319 internal.bound_this → #100317]; followup-3 [callback #100319 #100319 internal.bound_this → #100317] |
| D0 | required | scoped-path-contrast /  | 100317 | T0 |


## B / N1 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100317 | #disclosure toggle · ready #100319 · ref counts 0/0/0/0 · back-1 [callback #100319 #100319 internal.bound_this → #100317]; back-2 [callback #100319 #100319 internal.bound_this → #100317]; back-3 [callback #100319 #100319 internal.bound_this → #100317]; followup-3 [callback #100319 #100319 internal.bound_this → #100317] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100317 | T0 |


## B / N2 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #disclosure toggle · ready #100331 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## B / N2 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | audited | locally-released / ready-membership-absent-in-both-complete-scopes | unmapped | #disclosure toggle · ready #100331 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |


## B / N3 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / another-scoped-consumer-persists | 100371 | #disclosure toggle · ready #100373 · ref counts 0/0/0/0 · back-1 [callback #100373 #100373 internal.bound_this → #100371]; back-2 [callback #100373 #100373 internal.bound_this → #100371]; back-3 [callback #100373 #100373 internal.bound_this → #100371]; followup-3 [callback #100373 #100373 internal.bound_this → #100371] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 100367 | #disclosure toggle · ready #100369 · ref counts 1/1/1/1 · back-1 [callback #100369 #100369 internal.bound_this → #100367]; back-2 [callback #100369 #100369 internal.bound_this → #100367]; back-3 [callback #100369 #100369 internal.bound_this → #100367]; followup-3 [callback #100369 #100369 internal.bound_this → #100367] |
| D0 | required | unknown / another-scoped-consumer-persists | 100371 | T0 |
| D1 | required | unknown / reference-membership-remains-or-rebound | 100367 | T1 |


## B / N3 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100371 | #disclosure toggle · ready #100373 · ref counts 0/0/0/0 · back-1 [callback #100373 #100373 internal.bound_this → #100371]; back-2 [callback #100373 #100373 internal.bound_this → #100371]; back-3 [callback #100373 #100373 internal.bound_this → #100371]; followup-3 [callback #100373 #100373 internal.bound_this → #100371] |
| T1 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 100367 | #disclosure toggle · ready #100369 · ref counts 1/1/1/1 · back-1 [callback #100369 #100369 internal.bound_this → #100367]; back-2 [callback #100369 #100369 internal.bound_this → #100367]; back-3 [callback #100369 #100369 internal.bound_this → #100367]; followup-3 [callback #100369 #100369 internal.bound_this → #100367] |
| D0 | required | attributed / all-receiver-paths-bound-to-action | 100371 | T0 |
| D1 | audited | unaffected-current-member / all-observed-receiver-paths-independent-of-action | 100367 | T1 |


## B / N4 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / reference-membership-remains-or-rebound | 100353 | #disclosure toggle · ready #100355 · ref counts 1/1/1/1 · back-1 [callback #100355 #100355 internal.bound_this → #100353]; back-2 [callback #100355 #100355 internal.bound_this → #100353]; back-3 [callback #100355 #100355 internal.bound_this → #100353]; followup-3 [callback #100355 #100355 internal.bound_this → #100353] |
| T1 | required | unknown / another-scoped-consumer-persists | 100345 | #disclosure toggle · ready #100347 · ref counts 0/0/0/0 · back-1 [callback #100347 #100347 internal.bound_this → #100345]; back-2 [callback #100347 #100347 internal.bound_this → #100345]; back-3 [callback #100347 #100347 internal.bound_this → #100345]; followup-3 [callback #100347 #100347 internal.bound_this → #100345] |
| D0 | required | unknown / reference-membership-remains-or-rebound | 100353 | T0 |
| D1 | required | unknown / another-scoped-consumer-persists | 100345 | T1 |


## B / N4 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 100353 | #disclosure toggle · ready #100355 · ref counts 1/1/1/1 · back-1 [callback #100355 #100355 internal.bound_this → #100353]; back-2 [callback #100355 #100355 internal.bound_this → #100353]; back-3 [callback #100355 #100355 internal.bound_this → #100353]; followup-3 [callback #100355 #100355 internal.bound_this → #100353] |
| T1 | required | attributed / unique-action-contrast-with-ordinary-strong-path | 100345 | #disclosure toggle · ready #100347 · ref counts 0/0/0/0 · back-1 [callback #100347 #100347 internal.bound_this → #100345]; back-2 [callback #100347 #100347 internal.bound_this → #100345]; back-3 [callback #100347 #100347 internal.bound_this → #100345]; followup-3 [callback #100347 #100347 internal.bound_this → #100345] |
| D0 | audited | unaffected-current-member / all-observed-receiver-paths-independent-of-action | 100353 | T0 |
| D1 | required | attributed / all-receiver-paths-bound-to-action | 100345 | T1 |


## B / N5 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / ambiguous-ready-membership | 100347, 100351 | #disclosure toggle · ready #100349 · ref counts 1/1/1/1 · back-1 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; back-2 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; back-3 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; followup-3 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351] |
| T1 | required | unknown / ambiguous-ready-membership | 100347, 100351 | #disclosure toggle · ready #100349 · ref counts 1/1/1/1 · back-1 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; back-2 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; back-3 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; followup-3 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351] |
| D0 | required | unknown / ambiguous-ready-membership | 100347, 100351 | T0, T1 |


## B / N5 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / ambiguous-ready-membership | 100347, 100351 | #disclosure toggle · ready #100349 · ref counts 1/1/1/1 · back-1 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; back-2 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; back-3 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; followup-3 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351] |
| T1 | required | unknown / ambiguous-ready-membership | 100347, 100351 | #disclosure toggle · ready #100349 · ref counts 1/1/1/1 · back-1 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; back-2 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; back-3 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351]; followup-3 [callback #100349 #100349 internal.bound_this → #100347 / callback #100353 #100353 internal.bound_this → #100351] |
| D0 | required | unknown / ambiguous-ready-membership | 100347, 100351 | T0, T1 |


## B / N6 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-callback-rebound | 100321 | #disclosure toggle · ready #100323 · ref counts 1/1/1/1 · back-1 [callback #127265 #127265 internal.bound_this → #100321]; back-2 [callback #127265 #127265 internal.bound_this → #100321]; back-3 [callback #127265 #127265 internal.bound_this → #100321]; followup-3 [callback #127265 #127265 internal.bound_this → #100321] |
| D0 | required | unknown / usual-callback-rebound | 100321 | T0 |


## B / N6 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-callback-rebound | 100321 | #disclosure toggle · ready #100323 · ref counts 1/1/1/1 · back-1 [callback #127265 #127265 internal.bound_this → #100321]; back-2 [callback #127265 #127265 internal.bound_this → #100321]; back-3 [callback #127265 #127265 internal.bound_this → #100321]; followup-3 [callback #127265 #127265 internal.bound_this → #100321] |
| D0 | required | unknown / usual-callback-rebound | 100321 | T0 |


## B / N7 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / reference-membership-remains-or-rebound | 100369 | #disclosure toggle · ready #100379 · ref counts 1/1/1/1 · back-1 [callback #100379 #100379 internal.bound_this → #100369]; back-2 [callback #100379 #100379 internal.bound_this → #100369]; back-3 [callback #100379 #100379 internal.bound_this → #100369]; followup-3 [callback #100379 #100379 internal.bound_this → #100369] |
| T1 | required | unknown / another-scoped-consumer-persists | unmapped | #disclosure toggle · ready #100363 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |
| D0 | required | unknown / reference-membership-remains-or-rebound | 100369 | T0 |


## B / N7 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | audited | unaffected-current-member / distinct-ordinary-path-with-public-sibling-response | 100369 | #disclosure toggle · ready #100379 · ref counts 1/1/1/1 · back-1 [callback #100379 #100379 internal.bound_this → #100369]; back-2 [callback #100379 #100379 internal.bound_this → #100369]; back-3 [callback #100379 #100379 internal.bound_this → #100369]; followup-3 [callback #100379 #100379 internal.bound_this → #100369] |
| T1 | audited | locally-released / ready-membership-absent-in-both-complete-scopes | unmapped | #disclosure toggle · ready #100363 · ref counts 0/0/0/0 · back-1 []; back-2 []; back-3 []; followup-3 [] |
| D0 | audited | unaffected-current-member / all-observed-receiver-paths-independent-of-action | 100369 | T0 |


## B / N8 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #disclosure toggle · ready #100339 · ref counts 0/0/0/0 · back-1 [callback #100339 unmapped receiver]; back-2 [callback #100339 unmapped receiver]; back-3 [callback #100339 unmapped receiver]; followup-3 [callback #100339 unmapped receiver] |


## B / N8 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / usual-strong-receiver-path-unverified | unmapped | #disclosure toggle · ready #100339 · ref counts 0/0/0/0 · back-1 [callback #100339 unmapped receiver]; back-2 [callback #100339 unmapped receiver]; back-3 [callback #100339 unmapped receiver]; followup-3 [callback #100339 unmapped receiver] |


## B / N9 / R13

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | scoped-membership-contrast /  | 100321 | #disclosure toggle · ready #100323 · ref counts 0/0/0/0 · back-1 [callback #100323 #100323 internal.bound_this → #100321]; back-2 [callback #100323 #100323 internal.bound_this → #100321]; back-3 [callback #100323 #100323 internal.bound_this → #100321]; followup-3 [callback #100323 #100323 internal.bound_this → #100321] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 100321 | #side-events click · ready #100325 · ref counts 1/1/1/1 · back-1 [callback #100325 #100325 internal.bound_this → #100321]; back-2 [callback #100325 #100325 internal.bound_this → #100321]; back-3 [callback #100325 #100325 internal.bound_this → #100321]; followup-3 [callback #100325 #100325 internal.bound_this → #100321] |
| D0 | required | unknown / another-observed-owner-live | 100321 | T0 |


## B / N9 / R14

| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |
| --- | --- | --- | --- | --- |
| T0 | required | unknown / action-attribution-ambiguous | 100321 | #disclosure toggle · ready #100323 · ref counts 0/0/0/0 · back-1 [callback #100323 #100323 internal.bound_this → #100321]; back-2 [callback #100323 #100323 internal.bound_this → #100321]; back-3 [callback #100323 #100323 internal.bound_this → #100321]; followup-3 [callback #100323 #100323 internal.bound_this → #100321] |
| T1 | required | unknown / reference-membership-remains-or-rebound | 100321 | #side-events click · ready #100325 · ref counts 1/1/1/1 · back-1 [callback #100325 #100325 internal.bound_this → #100321]; back-2 [callback #100325 #100325 internal.bound_this → #100321]; back-3 [callback #100325 #100325 internal.bound_this → #100321]; followup-3 [callback #100325 #100325 internal.bound_this → #100321] |
| D0 | required | unknown / another-observed-owner-live | 100321 | T0 |

