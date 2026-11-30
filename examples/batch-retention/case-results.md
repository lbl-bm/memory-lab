# R18 逐案对照

每格依次为 Hit@1／3／10、保守 MRR。最后三列为诊断排序前列相对 R4 的非目标增量、可展开的新非目标路径、外部判分确认的后续动作。所有未命中计 0。

| 批次与窗口 | 时点 | 正目标 | R4 | R17 | R18 保守 | R18 结构排序 | 非目标增量 @1/3/10 | 新非目标路径 | 后续动作 |
|---|---|---:|---|---|---|---|---|---:|---|
| a/channel-accumulate | series | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 0 | — |
| a/channel-accumulate | extended | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 0 | — |
| a/channel-replace | series | 4 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 1/3/3 · 0.458 | 0/0/0 | 4 | — |
| a/channel-replace | extended | 4 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 1/3/3 · 0.458 | 0/0/0 | 4 | — |
| a/channel-mixed | series | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 2 | sibling-consumed |
| a/channel-mixed | extended | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 2 | sibling-consumed |
| a/channel-released | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | — |
| a/channel-released | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | — |
| a/channel-rotate | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 3 | — |
| a/channel-rotate | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 3 | — |
| a/channel-delayed | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | drained-before-passive |
| a/channel-delayed | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | drained-before-passive |
| a/channel-shared | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | history-consumed, later-history-consumed |
| a/channel-shared | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | history-consumed, later-history-consumed |
| a/channel-late | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | exported-and-cleared before-extra |
| a/channel-late | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | exported-and-cleared before-extra |
| a/channel-lateReplace | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 1/3/3 | 5 | exported-and-cleared after-extra |
| a/channel-lateReplace | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 1/3/3 | 5 | exported-and-cleared after-extra |
| a/mutation-accumulate | series | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 0 | — |
| a/mutation-accumulate | extended | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 0 | — |
| a/mutation-replace | series | 4 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 1/3/3 · 0.458 | 0/0/0 | 4 | — |
| a/mutation-replace | extended | 4 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 1/3/3 · 0.458 | 0/0/0 | 4 | — |
| a/mutation-mixed | series | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 2 | sibling-consumed |
| a/mutation-mixed | extended | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 2 | sibling-consumed |
| a/mutation-released | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | — |
| a/mutation-released | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | — |
| a/mutation-rotate | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 3 | — |
| a/mutation-rotate | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 3 | — |
| a/mutation-delayed | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | drained-before-passive |
| a/mutation-delayed | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | drained-before-passive |
| a/mutation-shared | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | history-consumed, later-history-consumed |
| a/mutation-shared | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | history-consumed, later-history-consumed |
| a/mutation-late | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | exported-and-cleared before-extra |
| a/mutation-late | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | exported-and-cleared before-extra |
| a/mutation-lateReplace | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 1/3/3 | 5 | exported-and-cleared after-extra |
| a/mutation-lateReplace | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 1/3/3 | 5 | exported-and-cleared after-extra |
| b/mutation-lateReplace | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 1/3/3 | 5 | exported-and-cleared after-extra |
| b/mutation-lateReplace | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 1/3/3 | 5 | exported-and-cleared after-extra |
| b/mutation-late | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | exported-and-cleared before-extra |
| b/mutation-late | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | exported-and-cleared before-extra |
| b/mutation-shared | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | history-consumed, later-history-consumed |
| b/mutation-shared | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | history-consumed, later-history-consumed |
| b/mutation-delayed | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | drained-before-passive |
| b/mutation-delayed | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | drained-before-passive |
| b/mutation-rotate | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 3 | — |
| b/mutation-rotate | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 3 | — |
| b/mutation-released | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | — |
| b/mutation-released | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | — |
| b/mutation-mixed | series | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 2 | sibling-consumed |
| b/mutation-mixed | extended | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 2 | sibling-consumed |
| b/mutation-replace | series | 4 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 1/3/3 · 0.458 | 0/0/0 | 4 | — |
| b/mutation-replace | extended | 4 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 1/3/3 · 0.458 | 0/0/0 | 4 | — |
| b/mutation-accumulate | series | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 0 | — |
| b/mutation-accumulate | extended | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 0 | — |
| b/channel-lateReplace | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 1/3/3 | 5 | exported-and-cleared after-extra |
| b/channel-lateReplace | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 1/3/3 | 5 | exported-and-cleared after-extra |
| b/channel-late | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | exported-and-cleared before-extra |
| b/channel-late | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | exported-and-cleared before-extra |
| b/channel-shared | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | history-consumed, later-history-consumed |
| b/channel-shared | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | history-consumed, later-history-consumed |
| b/channel-delayed | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | drained-before-passive |
| b/channel-delayed | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | drained-before-passive |
| b/channel-rotate | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 3 | — |
| b/channel-rotate | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 3 | — |
| b/channel-released | series | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | — |
| b/channel-released | extended | 0 | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 · — | 0/0/0 | 0 | — |
| b/channel-mixed | series | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 2 | sibling-consumed |
| b/channel-mixed | extended | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 2 | sibling-consumed |
| b/channel-replace | series | 4 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 1/3/3 · 0.458 | 0/0/0 | 4 | — |
| b/channel-replace | extended | 4 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 0/0/0 · 0.000 | 1/3/3 · 0.458 | 0/0/0 | 4 | — |
| b/channel-accumulate | series | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 0 | — |
| b/channel-accumulate | extended | 4 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 1/3/3 · 0.458 | 0/0/0 | 0 | — |
