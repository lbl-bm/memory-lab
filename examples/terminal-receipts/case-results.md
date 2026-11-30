# R17 逐案对照

每格给出 Hit@1/3/10 的命中数和未命中计零的保守 MRR。正目标数在同一行列出。额外导出单列且计入包含它的合计。

| 批/用例 | 正目标 | R4 | R14 | R15 | R16 | R17 保守 | R17 作用域诊断 | 非目标 @1/3/10 保守 → 诊断 | 诊断结论 |
|---|---:|---|---|---|---|---|---|---|---|
| a/abort-omission | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 1/1/1 · 1 | 0/0/0 → 0/0/0 | verified-scoped-path |
| a/abort-released | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | released-at-all-post-checkpoints |
| a/abort-standby | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | standby-observed |
| a/abort-sibling | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 1/1/1 · 1 | 0/0/0 → 0/0/0 | verified-scoped-path |
| a/abort-second-lease | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | exclusive-retirement-not-granted |
| a/abort-second-owner | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | other-or-opaque-owner |
| a/abort-queued | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | subsequent-demand-observed |
| a/abort-rebound | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | exclusive-retirement-unverified |
| a/abort-unfinished | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | terminal-completion-unobserved |
| a/abort-unattested | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 → 0/0/0 | unbound-automation-source |
| a/stream-omission | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 1/1/1 · 1 | 0/0/0 → 0/0/0 | verified-scoped-path |
| a/stream-released | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | released-at-all-post-checkpoints |
| a/stream-standby | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | standby-observed |
| a/stream-sibling | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 1/1/1 · 1 | 0/0/0 → 0/0/0 | verified-scoped-path |
| a/stream-second-lease | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | exclusive-retirement-not-granted |
| a/stream-second-owner | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | other-or-opaque-owner |
| a/stream-queued | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | subsequent-demand-observed |
| a/stream-rebound | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | exclusive-retirement-unverified |
| a/stream-unfinished | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | terminal-completion-unobserved |
| a/stream-unattested | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 → 0/0/0 | unbound-automation-source |
| b/stream-unattested | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 → 0/0/0 | unbound-automation-source |
| b/stream-unfinished | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | terminal-completion-unobserved |
| b/stream-rebound | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | exclusive-retirement-unverified |
| b/stream-queued | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | subsequent-demand-observed |
| b/stream-second-owner | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | other-or-opaque-owner |
| b/stream-second-lease | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | exclusive-retirement-not-granted |
| b/stream-sibling | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 1/1/1 · 1 | 0/0/0 → 0/0/0 | verified-scoped-path |
| b/stream-standby | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | standby-observed |
| b/stream-released | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | released-at-all-post-checkpoints |
| b/stream-omission | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 1/1/1 · 1 | 0/0/0 → 0/0/0 | verified-scoped-path |
| b/abort-unattested | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 → 0/0/0 | unbound-automation-source |
| b/abort-unfinished | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | terminal-completion-unobserved |
| b/abort-rebound | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | exclusive-retirement-unverified |
| b/abort-queued | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | subsequent-demand-observed |
| b/abort-second-owner | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | other-or-opaque-owner |
| b/abort-second-lease | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | exclusive-retirement-not-granted |
| b/abort-sibling | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 1/1/1 · 1 | 0/0/0 → 0/0/0 | verified-scoped-path |
| b/abort-standby | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | standby-observed |
| b/abort-released | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 0/0/0 | released-at-all-post-checkpoints |
| b/abort-omission | 1 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 0/0/0 · 0 | 1/1/1 · 1 | 0/0/0 → 0/0/0 | verified-scoped-path |
| a/abort-late-export | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 1/1/1 | verified-scoped-path |
| a/stream-late-export | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 1/1/1 | verified-scoped-path |
| b/abort-late-export | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 1/1/1 | verified-scoped-path |
| b/stream-late-export | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 → 1/1/1 | verified-scoped-path |

## 展开和冷开销

原路径是供展开的普通候选路径。新增非目标路径包括已释放对象的原工作路径和歧义时的竞争边。审计总数计入所有不同见证路径和每条未提权决定。机器报告另列重复检查点和需人工追查的未决说明。冷运行字段为毫秒 / worker 峰值 MiB。

| 批/用例 | 原非目标路径 | 新非目标路径 | 全部新增展开 保守/诊断 | 图工作 保守/诊断 | 冷进程 R4、保守、诊断 |
|---|---:|---:|---:|---:|---|
| a/abort-omission | 30 | 0 | 3/2 | 50755/50755 | 965/108.152，972/115.859，1005/114.66 |
| a/abort-released | 30 | 2 | 3/3 | 50726/50726 | 856/102.867，884/103.223，886/102.953 |
| a/abort-standby | 29 | 0 | 1/1 | 50301/50301 | 963/107.781，987/108.023，983/107.148 |
| a/abort-sibling | 40 | 0 | 3/2 | 51160/51160 | 998/108.031，978/114.445，957/115.836 |
| a/abort-second-lease | 32 | 0 | 1/1 | 50240/50240 | 974/111.898，996/111.254，981/112.281 |
| a/abort-second-owner | 32 | 3 | 4/4 | 50429/50429 | 1022/110.93，2721/111.598，997/113.551 |
| a/abort-queued | 39 | 0 | 1/1 | 50426/50426 | 978/108.184，993/107.18，977/107.992 |
| a/abort-rebound | 31 | 0 | 1/1 | 50274/50274 | 974/107.805，982/107.406，975/109.805 |
| a/abort-unfinished | 29 | 0 | 1/1 | 50301/50301 | 981/107.504，980/107.188，982/107.098 |
| a/abort-unattested | 30 | 0 | 1/1 | 50297/50297 | 967/106.938，990/106.996，970/106.988 |
| a/stream-omission | 30 | 0 | 3/2 | 50740/50740 | 950/108.313，989/114.352，984/114.988 |
| a/stream-released | 28 | 2 | 3/3 | 50721/50721 | 846/101.996，861/102.5，851/102.895 |
| a/stream-standby | 33 | 0 | 1/1 | 50282/50282 | 989/106.746，988/108.074，975/108.672 |
| a/stream-sibling | 39 | 0 | 3/2 | 51130/51130 | 959/107.672，984/113.828，1009/115.422 |
| a/stream-second-lease | 35 | 0 | 1/1 | 50252/50252 | 986/111.934，973/111.895，1000/111.996 |
| a/stream-second-owner | 35 | 3 | 4/4 | 50441/50441 | 973/110.688，1000/110.992，997/111.367 |
| a/stream-queued | 40 | 0 | 1/1 | 50384/50384 | 966/108.707，980/107.191，1006/108.863 |
| a/stream-rebound | 33 | 0 | 1/1 | 50282/50282 | 956/106.262，973/108.773，976/107.082 |
| a/stream-unfinished | 33 | 0 | 1/1 | 50282/50282 | 957/107.258，987/109.172，984/107.367 |
| a/stream-unattested | 30 | 0 | 1/1 | 50282/50282 | 957/107.781，962/107.246，981/107.254 |
| b/stream-unattested | 30 | 0 | 1/1 | 50282/50282 | 966/107.242，966/107.41，1006/107.957 |
| b/stream-unfinished | 33 | 0 | 1/1 | 50282/50282 | 967/107.719，980/107.008，980/107.207 |
| b/stream-rebound | 33 | 0 | 1/1 | 50282/50282 | 950/107.754，966/109.254，978/107.098 |
| b/stream-queued | 40 | 0 | 1/1 | 50359/50359 | 949/106.254，980/107.293，970/108.445 |
| b/stream-second-owner | 35 | 3 | 4/4 | 50441/50441 | 985/110.582，1001/111.914，988/110.668 |
| b/stream-second-lease | 35 | 0 | 1/1 | 50252/50252 | 983/112.066，1002/110.809，1023/111.742 |
| b/stream-sibling | 39 | 0 | 3/2 | 51112/51112 | 956/107.289，1011/114.793，991/115.641 |
| b/stream-standby | 33 | 0 | 1/1 | 50282/50282 | 941/107.492，956/107.754，965/107.012 |
| b/stream-released | 28 | 2 | 3/3 | 50721/50721 | 843/103.141，850/103.414，900/102.645 |
| b/stream-omission | 30 | 0 | 3/2 | 50739/50739 | 944/107.035，1033/113.801，981/114.656 |
| b/abort-unattested | 30 | 0 | 1/1 | 50297/50297 | 936/107.813，949/108.723，985/109.203 |
| b/abort-unfinished | 29 | 0 | 1/1 | 50301/50301 | 955/107.074，959/107.527，965/107.129 |
| b/abort-rebound | 31 | 0 | 1/1 | 50274/50274 | 942/107.473，979/108.523，954/108.426 |
| b/abort-queued | 39 | 0 | 1/1 | 50410/50410 | 954/108.547，985/108.926，984/107.945 |
| b/abort-second-owner | 32 | 3 | 4/4 | 50429/50429 | 993/111.754，1013/111.926，1013/111.227 |
| b/abort-second-lease | 32 | 0 | 1/1 | 50240/50240 | 986/110.887，1013/112.992，1005/113.105 |
| b/abort-sibling | 40 | 0 | 3/2 | 51160/51160 | 994/107.445，996/115.813，1002/115.648 |
| b/abort-standby | 29 | 0 | 1/1 | 50301/50301 | 985/106.473，982/109.191，972/107.957 |
| b/abort-released | 30 | 2 | 3/3 | 50725/50725 | 854/103.258，888/103.891，904/103.445 |
| b/abort-omission | 30 | 0 | 3/2 | 50756/50756 | 971/107.723，998/115.348，1010/114.984 |
| a/abort-late-export | 31 | 2 | 3/2 | 50756/50756 | 954/107.844，985/115.477，960/115.418 |
| a/stream-late-export | 31 | 2 | 3/2 | 50741/50741 | 964/108.82，979/115.891，973/114.504 |
| b/abort-late-export | 31 | 2 | 3/2 | 50757/50757 | 972/107.109，956/115.215，1004/115.855 |
| b/stream-late-export | 31 | 2 | 3/2 | 50739/50739 | 957/108.859，985/114.574，963/114.621 |

## 历史普通窗口

| 批/来源/用例 | 正目标 | R4 Hit@1/3/10 | 最终 R17 Hit@1/3/10 · MRR | 排序与候选摘要相同 |
|---|---:|---|---|---|
| a/new/svg-terminal-selective | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/new/svg-released | 0 | 0/0/0 | 0/0/0 · — | true |
| a/new/svg-active-sibling | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/new/svg-only-weak | 0 | 0/0/0 | 0/0/0 · — | true |
| a/new/svg-inspector-only | 0 | 0/0/0 | 0/0/0 · — | true |
| a/new/svg-parked-twin | 0 | 0/0/0 | 0/0/0 · — | true |
| a/new/svg-no-return | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/new/channel-terminal-selective | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/new/channel-released | 0 | 0/0/0 | 0/0/0 · — | true |
| a/new/channel-active-sibling | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/new/channel-only-weak | 0 | 0/0/0 | 0/0/0 · — | true |
| a/new/channel-inspector-only | 0 | 0/0/0 | 0/0/0 · — | true |
| a/new/channel-parked-twin | 0 | 0/0/0 | 0/0/0 · — | true |
| a/new/channel-no-return | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r3/A01 | 1 | 1/1/1 | 1/1/1 · 1 | true |
| a/r3/A02 | 1 | 0/1/1 | 0/1/1 · 0.5 | true |
| a/r3/A03 | 0 | 0/0/0 | 0/0/0 · — | true |
| a/r3/A04 | 0 | 0/0/0 | 0/0/0 · — | true |
| a/r3/B01 | 1 | 0/1/1 | 0/1/1 · 0.5 | true |
| a/r3/B02 | 1 | 0/1/1 | 0/1/1 · 0.5 | true |
| a/r3/B03 | 1 | 0/0/1 | 0/0/1 · 0.167 | true |
| a/r3/B04 | 0 | 0/0/0 | 0/0/0 · — | true |
| a/r3/B05 | 0 | 0/0/0 | 0/0/0 · — | true |
| a/r3/B06 | 0 | 0/0/0 | 0/0/0 · — | true |
| a/r3/C01 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r3/C02 | 0 | 0/0/0 | 0/0/0 · — | true |
| a/r3/C03 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r3/C04 | 0 | 0/0/0 | 0/0/0 · — | true |
| a/development/C1 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/development/C2 | 0 | 0/0/0 | 0/0/0 · — | true |
| a/development/C3 | 0 | 0/0/0 | 0/0/0 · — | true |
| a/development/C4 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/development/C5 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r13/S3 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r13/C1 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r13/F3 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r14/N1 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r14/N3 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r14/N8 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r15/S3 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r15/Q1 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| a/r15/Q3 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/new/channel-no-return | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/new/channel-parked-twin | 0 | 0/0/0 | 0/0/0 · — | true |
| b/new/channel-inspector-only | 0 | 0/0/0 | 0/0/0 · — | true |
| b/new/channel-only-weak | 0 | 0/0/0 | 0/0/0 · — | true |
| b/new/channel-active-sibling | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/new/channel-released | 0 | 0/0/0 | 0/0/0 · — | true |
| b/new/channel-terminal-selective | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/new/svg-no-return | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/new/svg-parked-twin | 0 | 0/0/0 | 0/0/0 · — | true |
| b/new/svg-inspector-only | 0 | 0/0/0 | 0/0/0 · — | true |
| b/new/svg-only-weak | 0 | 0/0/0 | 0/0/0 · — | true |
| b/new/svg-active-sibling | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/new/svg-released | 0 | 0/0/0 | 0/0/0 · — | true |
| b/new/svg-terminal-selective | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r3/A01 | 1 | 1/1/1 | 1/1/1 · 1 | true |
| b/r3/A02 | 1 | 0/1/1 | 0/1/1 · 0.5 | true |
| b/r3/A03 | 0 | 0/0/0 | 0/0/0 · — | true |
| b/r3/A04 | 0 | 0/0/0 | 0/0/0 · — | true |
| b/r3/B01 | 1 | 0/1/1 | 0/1/1 · 0.5 | true |
| b/r3/B02 | 1 | 0/1/1 | 0/1/1 · 0.5 | true |
| b/r3/B03 | 1 | 0/0/1 | 0/0/1 · 0.167 | true |
| b/r3/B04 | 0 | 0/0/0 | 0/0/0 · — | true |
| b/r3/B05 | 0 | 0/0/0 | 0/0/0 · — | true |
| b/r3/B06 | 0 | 0/0/0 | 0/0/0 · — | true |
| b/r3/C01 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r3/C02 | 0 | 0/0/0 | 0/0/0 · — | true |
| b/r3/C03 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r3/C04 | 0 | 0/0/0 | 0/0/0 · — | true |
| b/development/C1 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/development/C2 | 0 | 0/0/0 | 0/0/0 · — | true |
| b/development/C3 | 0 | 0/0/0 | 0/0/0 · — | true |
| b/development/C4 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/development/C5 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r13/S3 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r13/C1 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r13/F3 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r14/N1 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r14/N3 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r14/N8 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r15/S3 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r15/Q1 | 1 | 0/0/0 | 0/0/0 · 0 | true |
| b/r15/Q3 | 1 | 0/0/0 | 0/0/0 · 0 | true |

## 回执消融

每种变体在两种机制和两批采集中各运行一次。物理阶段路径重复时，在开始排序前返回 unknown。

| 变体 | 运行 | 完整排序与 R4 相同 | 仍有作用域命中 | 原因 |
|---|---:|---:|---:|---|
| without | 4 | 4 | 0 | terminal-receipt-missing |
| journal-order | 4 | 4 | 0 | unordered-or-mismatched-receipt |
| wrong-scope | 4 | 4 | 0 | scope-key-not-in-ordinary-heap |
| wrong-receiver | 4 | 4 | 0 | ambiguous-or-missing-active-receiver |
| wrong-key | 4 | 4 | 0 | scope-key-not-in-ordinary-heap |
| wrong-heap | 4 | 4 | 0 | ordinary-snapshot-digest-mismatch |
| duplicate-stage-path | 4 | 0 | 0 | reused-checkpoint |
| duplicate | 4 | 4 | 0 | missing-or-duplicate-receipt |
| missing | 4 | 4 | 0 | missing-or-duplicate-receipt |
| wrong-session | 4 | 4 | 0 | unbound-automation-source |
| damaged | 4 | 4 | 0 | receipt-digest-mismatch |
| source-absent | 4 | 4 | 0 | unbound-automation-source |
| field-order | 4 | 0 | 4 | 有效的等价回执 |
