# 固定快照上的保留线索排序

输入摘要 `0af4b180d5c88ee467c62933fae06fbcaf1b28c38ef6c0cafc9681efbd1e098b`。Node v24.13.0，Chromium 158.0.8127.37，MemLab 2.0.6。

旧排序 `fd21543ea200a1e276ad5d05e4151a9c2dc6bef2`，新排序 `de06472259120fd44b73b69381b3ba1cda24bb2e`。每个正例指定一个操作进行中独立读取的对象。已产出报告的未入选、未入榜对象在 MRR 中计零。运行失败与缺少产出单列。

| 集合 | 可比/计划 | 正例 | Hit@3 旧→新 | Hit@10 旧→新 | MRR 旧→新（差值） | 负例 | 无关 Top3 旧→新 | 无关 Top10 旧→新 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| all | 14/14 | 7 | 1→4 | 2→5 | 0.171→0.386 (+0.214) | 7 | 6→6 | 8→9 |
| dev | 4/4 | 2 | 1→2 | 1→2 | 0.500→0.750 (+0.25) | 2 | 3→3 | 4→4 |
| holdout | 10/10 | 5 | 0→2 | 1→3 | 0.040→0.240 (+0.2) | 5 | 3→3 | 4→5 |
| synthetic | 10/10 | 5 | 1→4 | 2→5 | 0.240→0.540 (+0.3) | 5 | 6→6 | 8→9 |
| publicLibraries | 4/4 | 2 | 0→0 | 0→0 | 0.000→0.000 (0) | 2 | 0→0 | 0→0 |

每个正例的命中分母为 1，Δ 列依次是 Hit@3、Hit@10 和倒数名次的变化。负例列记录这些正常操作在前三、前十条探索线索中占了几个位置。

| 案例 | 数据/集合 | 独立标签 | 首个正确对象旧→新 | Δ3 / Δ10 / ΔRR | 正常线索@3 旧→新 | 正常线索@10 旧→新 | MemLab 聚类数 / 标签对象 | 旧/新/MemLab 毫秒 |
|---|---|---|---|---|---|---|---|---|
| A01 direct | synthetic/dev | 正例 1 | 1→1 | 0 / 0 / 0 | — | — | 0 / 未见于代表路径 | 1144 / 1158 / 11133 |
| A02 box | synthetic/dev | 正例 1 | 未入榜→2 | +1 / +1 / +0.5 | — | — | 0 / 未见于代表路径 | 962 / 972 / 1311 |
| A03 bounded | synthetic/dev | 负例 | — | — | 0→0 | 0→0 | 0 / 未见于代表路径 | 965 / 952 / 1294 |
| A04 filling | synthetic/dev | 负例 | — | — | 3→3 | 4→4 | 0 / 未见于代表路径 | 955 / 966 / 1283 |
| B01 dictionary | synthetic/holdout | 正例 1 | 未入榜→2 | +1 / +1 / +0.5 | — | — | 0 / 未见于代表路径 | 962 / 957 / 1301 |
| B02 tuple | synthetic/holdout | 正例 1 | 未入榜→2 | +1 / +1 / +0.5 | — | — | 0 / 未见于代表路径 | 967 / 1025 / 1318 |
| B03 later | synthetic/holdout | 正例 1 | 5→5 | 0 / 0 / 0 | — | — | 0 / 未见于代表路径 | 972 / 980 / 3259 |
| B04 deferred | synthetic/holdout | 负例 | — | — | 0→0 | 0→0 | 0 / 未见于代表路径 | 831 / 838 / 1290 |
| B05 box-filling | synthetic/holdout | 负例 | — | — | 3→3 | 4→5 | 0 / 未见于代表路径 | 967 / 946 / 1314 |
| B06 box-bounded | synthetic/holdout | 负例 | — | — | 0→0 | 0→0 | 0 / 未见于代表路径 | 956 / 961 / 1268 |
| C01 ol-before | real-library/holdout | 正例 1 | 未入榜→未入榜 | 0 / 0 / 0 | — | — | 1 / 仅在路径中 | 1229 / 1229 / 1475 |
| C02 ol-after | real-library/holdout | 负例 | — | — | 0→0 | 0→0 | 0 / 未见于代表路径 | 1192 / 1206 / 1489 |
| C03 choices-open | real-library/holdout | 正例 1 | 未入榜→未入榜 | 0 / 0 / 0 | — | — | 2 / 仅在路径中 | 1010 / 1034 / 1392 |
| C04 choices-destroy | real-library/holdout | 负例 | — | — | 0→0 | 0→0 | 1 / 未见于代表路径 | 1028 / 1005 / 1369 |

正例目标进入候选样本 7/7→7/7。异常判定 unknown 14/14→14/14。负例异常误报 0/7→0/7。检查行中证据不足 208/245→204/245。

## 采样与判定

| 案例 | 旧/新执行 | 已检查 旧/新 | 遗漏组/已选组内遗漏对象（旧→新） | 行级 unknown 旧/新 | 排序状态 旧→新 | 异常状态 旧→新 |
|---|---|---:|---|---:|---|---|
| A01 | produced / 0 / produced / 0 | 5 / 5 | 0/0→0/0 | 1 / 1 | leads-found→leads-found | unknown→unknown |
| A02 | produced / 0 / produced / 0 | 10 / 10 | 0/0→0/0 | 6 / 5 | leads-found→leads-found | unknown→unknown |
| A03 | produced / 0 / produced / 0 | 1 / 1 | 0/0→0/0 | 1 / 1 | unknown→unknown | unknown→unknown |
| A04 | produced / 0 / produced / 0 | 5 / 5 | 0/0→0/0 | 1 / 1 | leads-found→leads-found | unknown→unknown |
| B01 | produced / 0 / produced / 0 | 10 / 10 | 0/0→0/0 | 6 / 5 | leads-found→leads-found | unknown→unknown |
| B02 | produced / 0 / produced / 0 | 10 / 10 | 0/0→0/0 | 6 / 5 | leads-found→leads-found | unknown→unknown |
| B03 | produced / 0 / produced / 0 | 10 / 10 | 0/0→0/0 | 2 / 2 | leads-found→leads-found | unknown→unknown |
| B04 | produced / 0 / produced / 0 | 5 / 5 | 0/0→0/0 | 0 / 0 | no-ranked-leads→no-ranked-leads | unknown→unknown |
| B05 | produced / 0 / produced / 0 | 10 / 10 | 0/0→0/0 | 6 / 5 | leads-found→leads-found | unknown→unknown |
| B06 | produced / 0 / produced / 0 | 2 / 2 | 0/0→0/0 | 2 / 2 | unknown→unknown | unknown→unknown |
| C01 | produced / 2 / produced / 2 | 64 / 64 | 8/440→8/440 | 64 / 64 | unknown→unknown | unknown→unknown |
| C02 | produced / 0 / produced / 0 | 23 / 23 | 0/0→0/0 | 23 / 23 | unknown→unknown | unknown→unknown |
| C03 | produced / 2 / produced / 2 | 57 / 57 | 3/107→3/107 | 57 / 57 | unknown→unknown | unknown→unknown |
| C04 | produced / 0 / produced / 0 | 33 / 33 | 0/0→0/0 | 33 / 33 | unknown→unknown | unknown→unknown |

最多选 16 组，每组 8 个对象，总计 64 个。未选组中的对象数未枚举。默认 MemLab 使用同一采集中的基线、挂载目标和复查三帧，返回聚类的代表持有路径。表中只报告代表端点、路径中间位置及聚类覆盖。两版排序均读取基线、五次关闭与复查，指标限定于对象次序。
