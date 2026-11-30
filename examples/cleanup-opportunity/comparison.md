# R7 同字节对象对照

表内三个数依次为 R4、R6、R7。正目标沿用首次挂载时的独立对象标签。可评分的未入榜标签计 0。每份采集有自己的分母。负例审查量按实际可见对象计数。

|采集|正标签|Hit@3|Hit@10|并列保守 MRR|负例数|负例前三|负例前十|
|---|---:|---|---|---|---:|---|---|
|quality-v1|7|4/7 / 4/7 / 4/7|5/7 / 5/7 / 5/7|0.381 / 0.381 / 0.381|7|6 / 6 / 6|9 / 9 / 9|
|quality-repeat|7|4/7 / 4/7 / 4/7|5/7 / 5/7 / 5/7|0.381 / 0.381 / 0.381|7|6 / 6 / 6|9 / 9 / 9|
|browser-witness|5|5/5 / 5/5 / 5/5|5/5 / 5/5 / 5/5|1.000 / 1.000 / 1.000|7|3 / 3 / 3|3 / 3 / 3|
|browser-repeat|5|5/5 / 5/5 / 5/5|5/5 / 5/5 / 5/5|1.000 / 1.000 / 1.000|7|3 / 3 / 3|3 / 3 / 3|
|review-primary|5|4/5 / 5/5 / 4/5|4/5 / 5/5 / 4/5|0.400 / 0.600 / 0.400|6|9 / 9 / 9|11 / 11 / 11|
|review-repeat|5|4/5 / 5/5 / 4/5|4/5 / 5/5 / 4/5|0.400 / 0.600 / 0.400|6|9 / 9 / 9|11 / 11 / 11|
|dispatch-primary|4|0/4 / 3/4 / 0/4|0/4 / 3/4 / 0/4|0.000 / 0.500 / 0.000|6|0 / 3 / 0|0 / 4 / 0|
|dispatch-repeat|4|0/4 / 3/4 / 0/4|0/4 / 3/4 / 0/4|0.000 / 0.500 / 0.000|6|0 / 3 / 0|0 / 4 / 0|
|r7-primary|5|0/5 / 5/5 / 4/5|0/5 / 5/5 / 4/5|0.000 / 0.900 / 0.800|9|0 / 15 / 0|0 / 20 / 0|
|r7-primary 仅留出|4|0/4 / 4/4 / 3/4|0/4 / 4/4 / 3/4|0.000 / 0.875 / 0.750|6|0 / 9 / 0|0 / 12 / 0|
|r7-repeat|5|0/5 / 5/5 / 4/5|0/5 / 5/5 / 4/5|0.000 / 0.900 / 0.800|9|0 / 15 / 0|0 / 20 / 0|
|r7-repeat 仅留出|4|0/4 / 4/4 / 3/4|0/4 / 4/4 / 3/4|0.000 / 0.875 / 0.750|6|0 / 9 / 0|0 / 12 / 0|

## 样本覆盖与开销

选取上限为每组 8 个、每例 16 组和 64 个对象。省略组的对象总数未枚举。案例返回退出码 2 时，仅对已经抽查的对象评分。运行时为同一机器三次独立 CLI 的墙钟毫秒。

|采集|产出 / 总数|部分报告|正目标入选|复查路径覆盖 R4/R6/R7|R7 完成凭据目标|抽查对象|遗漏组 / 入选组遗漏对象|未知行 R4/R6/R7|耗时 ms R4/R6/R7|
|---|---:|---:|---:|---|---:|---:|---|---|---|
|quality-v1|14/14|2|7/7|5 / 5 / 5|0|245|11 / 547|204 / 204 / 204|16188 / 16153 / 16983|
|quality-repeat|14/14|2|7/7|5 / 5 / 5|0|245|11 / 547|204 / 204 / 204|16083 / 16116 / 16098|
|browser-witness|12/12|2|5/5|5 / 5 / 5|0|246|11 / 547|223 / 223 / 223|15314 / 15423 / 15380|
|browser-repeat|12/12|2|5/5|5 / 5 / 5|0|246|11 / 547|223 / 223 / 223|14137 / 14290 / 14142|
|review-primary|9/9|2|5/5|4 / 5 / 4|0|149|0 / 16|123 / 119 / 123|11610 / 12292 / 11799|
|review-repeat|9/9|2|5/5|4 / 5 / 4|0|149|0 / 16|122 / 118 / 122|11522 / 11510 / 11593|
|dispatch-primary|9/9|5|4/4|0 / 3 / 0|0|175|0 / 69|169 / 154 / 169|11975 / 11979 / 11956|
|dispatch-repeat|9/9|5|4/4|0 / 3 / 0|0|175|0 / 69|169 / 154 / 169|11861 / 11960 / 12079|
|r7-primary|14/14|14|5/5|0 / 5 / 4|4|553|0 / 266|553 / 512 / 549|19276 / 19427 / 21136|
|r7-repeat|14/14|14|5/5|0 / 5 / 4|4|553|0 / 266|553 / 512 / 549|19221 / 19348 / 21082|

## 逐案、逐目标

每个正标签分母为 1。名次后的区间是相同证据分数的组。审查一列列出 Top 3、Top 10 的实际可见对象数，含混合样例的存活兄弟。完整 JSON 同时报出各例中排在前列的非目标对象数、覆盖不足原因和原登记身份。

### quality-v1

冻结摘要 `0af4b180d5c88ee467c62933fae06fbcaf1b28c38ef6c0cafc9681efbd1e098b`。

|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|
|---|---|---:|---:|---:|---|---|---|
|A01 / @61245|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|A02 / @61245|正|2|2|2|ranked|missing-cleanup-evidence|3,5 / 3,5 / 3,5|
|A03 / @61245|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|A04 / @61245|负|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|B01 / @61245|正|2|2|2|ranked|missing-cleanup-evidence|3,5 / 3,5 / 3,5|
|B02 / @61245|正|2|2|2|ranked|missing-cleanup-evidence|3,5 / 3,5 / 3,5|
|B03 / @75813|正|5 [5–6]|5 [5–6]|5 [5–6]|ranked|missing-cleanup-evidence|3,8 / 3,8 / 3,8|
|B04 / @61245|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|B05 / @61245|负|2|2|2|ranked|missing-cleanup-evidence|3,5 / 3,5 / 3,5|
|B06 / @61245|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|C01 / @227351|正|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|C02 / @230561|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|C03 / @111651|正|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|C04 / @111631|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|

### quality-repeat

冻结摘要 `6f54257bdd16460748cfdf1b8e337d8429cb6821242e9ac9137172204b58b0a5`。

|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|
|---|---|---:|---:|---:|---|---|---|
|A01 / @61251|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|A02 / @61245|正|2|2|2|ranked|missing-cleanup-evidence|3,5 / 3,5 / 3,5|
|A03 / @61245|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|A04 / @61245|负|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|B01 / @61245|正|2|2|2|ranked|missing-cleanup-evidence|3,5 / 3,5 / 3,5|
|B02 / @61245|正|2|2|2|ranked|missing-cleanup-evidence|3,5 / 3,5 / 3,5|
|B03 / @75813|正|5 [5–6]|5 [5–6]|5 [5–6]|ranked|missing-cleanup-evidence|3,8 / 3,8 / 3,8|
|B04 / @61245|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|B05 / @61245|负|2|2|2|ranked|missing-cleanup-evidence|3,5 / 3,5 / 3,5|
|B06 / @61245|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|C01 / @227351|正|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|C02 / @230345|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|C03 / @111651|正|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|C04 / @111629|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|

### browser-witness

冻结摘要 `80a757461b623fb520b4118728cf1a8ccdcc2712e53ae36f743283d0102d528d`。

|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|
|---|---|---:|---:|---:|---|---|---|
|C01 / @280553|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|C02 / @284151|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|C03 / @130523|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|C04 / @130503|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|D01 / @68549|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|D02 / @68549|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|D03 / @68569|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|D04 / @68569|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|D05 / @68549|负|—|—|—|selected-unranked|missing-cleanup-evidence|3,3 / 3,3 / 3,3|
|D06 / @68547|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|H01 / @71783|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|H02 / @71729|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|

### browser-repeat

冻结摘要 `9e0f53a784d10f9446424728d695a5c244eea7d67e6d3f9dccb4522e0889fb4a`。

|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|
|---|---|---:|---:|---:|---|---|---|
|C01 / @280561|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|C02 / @281951|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|C03 / @130523|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|C04 / @130501|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|D01 / @68549|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|D02 / @68549|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|D03 / @68569|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|D04 / @68569|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|D05 / @68549|负|—|—|—|selected-unranked|missing-cleanup-evidence|3,3 / 3,3 / 3,3|
|D06 / @68547|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|H01 / @71783|正|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|H02 / @71729|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|

### review-primary

冻结摘要 `38e3b10b8410bd55ba8b990bfca1680653d3203847befb7ea42d5f93b73dd970`。

|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|
|---|---|---:|---:|---:|---|---|---|
|F01 / @99137|负|—|—|—|selected-unranked|missing-cleanup-evidence|3,3 / 3,3 / 3,3|
|F02 / @99095|负|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|P01 / @99149|正|2 [1–2]|2 [1–2]|2 [1–2]|ranked|missing-cleanup-evidence|3,7 / 3,7 / 3,7|
|P01 / @98943|正|1 [1–2]|1 [1–2]|1 [1–2]|ranked|missing-cleanup-evidence|—|
|P02 / @99065|正|2 [1–2]|2 [1–2]|2 [1–2]|ranked|missing-cleanup-evidence|3,7 / 3,7 / 3,7|
|P02 / @98859|正|1 [1–2]|1 [1–2]|1 [1–2]|ranked|missing-cleanup-evidence|—|
|N01 / @99055|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|N02 / @99087|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|N03 / @99119|负|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|J01 / @122361|正|—|1|—|selected-unranked|missing-cleanup-evidence|0,0 / 3,4 / 0,0|
|J02 / @122361|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|

### review-repeat

冻结摘要 `5e44afeb7c12420dfd28bca4f361a34bc467f8970a5c92aa1be531dac9d2f849`。

|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|
|---|---|---:|---:|---:|---|---|---|
|F01 / @99093|负|—|—|—|selected-unranked|missing-cleanup-evidence|3,3 / 3,3 / 3,3|
|F02 / @99095|负|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|P01 / @99111|正|2 [1–2]|2 [1–2]|2 [1–2]|ranked|missing-cleanup-evidence|3,7 / 3,7 / 3,7|
|P01 / @98903|正|1 [1–2]|1 [1–2]|1 [1–2]|ranked|missing-cleanup-evidence|—|
|P02 / @99065|正|2 [1–2]|2 [1–2]|2 [1–2]|ranked|missing-cleanup-evidence|3,7 / 3,7 / 3,7|
|P02 / @98859|正|1 [1–2]|1 [1–2]|1 [1–2]|ranked|missing-cleanup-evidence|—|
|N01 / @99055|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|N02 / @99087|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|N03 / @99095|负|1|1|1|ranked|missing-cleanup-evidence|3,4 / 3,4 / 3,4|
|J01 / @122361|正|—|1|—|selected-unranked|missing-cleanup-evidence|0,0 / 3,4 / 0,0|
|J02 / @122361|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|

### dispatch-primary

冻结摘要 `710a17ea553a538f9793b07de8b44e3292490323899279aff5fa8cb4377a151b`。

|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|
|---|---|---:|---:|---:|---|---|---|
|H01 / @122615|正|—|2 [1–2]|—|selected-unranked|missing-cleanup-evidence|0,0 / 3,7 / 0,0|
|H01 / @122345|正|—|1 [1–2]|—|selected-unranked|missing-cleanup-evidence|—|
|H02 / @122599|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 3,4 / 0,0|
|H02 / @122331|正|—|1|—|selected-unranked|missing-cleanup-evidence|—|
|H03 / @122601|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|H03 / @122329|负|—|—|—|absent-at-followup|missing-cleanup-evidence|—|
|H04 / @122597|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|H04 / @122311|负|—|—|—|selected-unranked|missing-cleanup-evidence|—|
|H05 / @122597|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|H05 / @122311|负|—|—|—|absent-at-followup|missing-cleanup-evidence|—|
|H06 / @122555|负|—|1|—|selected-unranked|missing-cleanup-evidence|0,0 / 3,4 / 0,0|
|X01 / @99377|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|X01 / @99225|正|—|—|—|selected-unranked|missing-cleanup-evidence|—|
|X02 / @99377|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|X02 / @99225|负|—|—|—|absent-at-followup|missing-cleanup-evidence|—|
|X03 / @99373|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|X03 / @99229|负|—|—|—|selected-unranked|missing-cleanup-evidence|—|

### dispatch-repeat

冻结摘要 `6e262bdc690f94751f7977b8003fce4ea59cda7c7a599c370ab777c41a604d21`。

|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|
|---|---|---:|---:|---:|---|---|---|
|H01 / @122615|正|—|2 [1–2]|—|selected-unranked|missing-cleanup-evidence|0,0 / 3,7 / 0,0|
|H01 / @122345|正|—|1 [1–2]|—|selected-unranked|missing-cleanup-evidence|—|
|H02 / @122599|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 3,4 / 0,0|
|H02 / @122331|正|—|1|—|selected-unranked|missing-cleanup-evidence|—|
|H03 / @122695|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|H03 / @122391|负|—|—|—|absent-at-followup|missing-cleanup-evidence|—|
|H04 / @122597|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|H04 / @122311|负|—|—|—|selected-unranked|missing-cleanup-evidence|—|
|H05 / @122597|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|H05 / @122311|负|—|—|—|absent-at-followup|missing-cleanup-evidence|—|
|H06 / @122555|负|—|1|—|selected-unranked|missing-cleanup-evidence|0,0 / 3,4 / 0,0|
|X01 / @99377|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|X01 / @99225|正|—|—|—|selected-unranked|missing-cleanup-evidence|—|
|X02 / @99377|负|—|—|—|absent-at-followup|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|X02 / @99225|负|—|—|—|absent-at-followup|missing-cleanup-evidence|—|
|X03 / @99373|负|—|—|—|selected-unranked|missing-cleanup-evidence|0,0 / 0,0 / 0,0|
|X03 / @99229|负|—|—|—|selected-unranked|missing-cleanup-evidence|—|

### r7-primary

冻结摘要 `f180729421275f9f0b7cc210ab590e01fe553e3aa5e9000c52cbe4f384bdba24`。

|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|
|---|---|---:|---:|---:|---|---|---|
|D01 / @122763|正|—|1|1|ranked|record 122751|0,0 / 3,4 / 1,1|
|D02 / @122733|负|—|—|—|absent-at-followup|scope-unavailable|0,0 / 0,0 / 0,0|
|D03 / @122735|负|—|1|—|selected-unranked|no-disposal-call-observed|0,0 / 3,4 / 0,0|
|D04 / @122733|负|—|1|—|selected-unranked|completion-not-observed-at-required-stage|0,0 / 3,4 / 0,0|
|L01 / @122969|正|—|1|1|ranked|record 122869|0,0 / 3,4 / 1,1|
|L02 / @122969|负|—|—|—|absent-at-followup|scope-unavailable|0,0 / 0,0 / 0,0|
|L03 / @122891|正|—|1 [1–2]|1|ranked|record 123395|0,0 / 3,5 / 1,1|
|L03 / @123409|负|—|2 [1–2]|—|selected-unranked|该对象无匹配登记，其他对象有见证|—|
|L04 / @123211|负|—|1|—|selected-unranked|scope-unavailable|0,0 / 3,4 / 0,0|
|L05 / @122733|负|—|3 [3–4]|—|selected-unranked|original-registration-not-continuously-observed-on-a-sampled-receiver|0,0 / 3,4 / 0,0|
|L06 / @123211|正|—|1|1|ranked|record 122885|0,0 / 3,4 / 1,1|
|L07 / @123219|负|—|—|—|selected-unranked|scope-unavailable|0,0 / 0,0 / 0,0|
|L07 / @122905|负|—|—|—|absent-at-followup|scope-unavailable|—|
|L08 / @122969|正|—|1|—|selected-unranked|missing-cleanup-evidence|0,0 / 3,4 / 0,0|
|L09 / @122725|负|—|1|—|selected-unranked|method-or-generation-changed|0,0 / 3,4 / 0,0|
|L10 / @122969|负|—|—|—|absent-at-followup|completion-not-observed-at-required-stage|0,0 / 0,0 / 0,0|

### r7-repeat

冻结摘要 `d224514dcea5e980dc493965b70a3af789db178116def1a886c14511aafbc0c1`。

|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|
|---|---|---:|---:|---:|---|---|---|
|D01 / @122741|正|—|1|1|ranked|record 122665|0,0 / 3,4 / 1,1|
|D02 / @122733|负|—|—|—|absent-at-followup|scope-unavailable|0,0 / 0,0 / 0,0|
|D03 / @122765|负|—|1|—|selected-unranked|no-disposal-call-observed|0,0 / 3,4 / 0,0|
|D04 / @122733|负|—|1|—|selected-unranked|completion-not-observed-at-required-stage|0,0 / 3,4 / 0,0|
|L01 / @122969|正|—|1|1|ranked|record 122869|0,0 / 3,4 / 1,1|
|L02 / @122969|负|—|—|—|absent-at-followup|scope-unavailable|0,0 / 0,0 / 0,0|
|L03 / @123219|正|—|2 [1–2]|1|ranked|record 122885|0,0 / 3,5 / 1,1|
|L03 / @122905|负|—|1 [1–2]|—|selected-unranked|该对象无匹配登记，其他对象有见证|—|
|L04 / @123211|负|—|1|—|selected-unranked|scope-unavailable|0,0 / 3,4 / 0,0|
|L05 / @122733|负|—|3 [3–4]|—|selected-unranked|original-registration-not-continuously-observed-on-a-sampled-receiver|0,0 / 3,4 / 0,0|
|L06 / @123211|正|—|1|1|ranked|record 122885|0,0 / 3,4 / 1,1|
|L07 / @123219|负|—|—|—|selected-unranked|scope-unavailable|0,0 / 0,0 / 0,0|
|L07 / @122905|负|—|—|—|absent-at-followup|scope-unavailable|—|
|L08 / @122969|正|—|1|—|selected-unranked|missing-cleanup-evidence|0,0 / 3,4 / 0,0|
|L09 / @122733|负|—|1|—|selected-unranked|method-or-generation-changed|0,0 / 3,4 / 0,0|
|L10 / @122969|负|—|—|—|absent-at-followup|completion-not-observed-at-required-stage|0,0 / 0,0 / 0,0|

## 取证成本

下表为相同业务流程分别打开和关闭额外生命周期取证的独立采集。两边都保留通用堆分析和独立评分探针。此表不增加排序评估分母。

|采集|配对控制|对象逐阶段生存一致|响应及登记更替一致|额外 RPC|额外证据字节|取证代码计时 ms|采集总 ms 开 / 关|
|---|---:|---:|---:|---:|---:|---:|---|
|primary|10|10|10|900|32592|1326.8|29283 / 28549|
|repeat|10|10|10|900|32592|1371.7|30228 / 27814|

逐例真实调用、快照清单、阶段证据和未经摘要的输出保存在 Windows 本机。见 [机器可读评分](results.json)、[保护性对照](guards.json) 与 [取证成本](observer-cost.json)。
