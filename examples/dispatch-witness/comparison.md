# R6 同字节对象对照

两个引擎分别启动实际 CLI。每个正标签计 1，未入榜的可评价目标计 0。复采独立列出。名次后的区间涵盖相同证据分数的对象，组内对象 ID 只决定显示顺序。

|采集|正标签|Hit@3，R4 → R6|Hit@10，R4 → R6|MRR，R4 → R6|负例数|负例前三，R4 → R6|负例前十，R4 → R6|
|---|---:|---:|---:|---:|---:|---:|---:|
|quality-v1|7|4/7 → 4/7|5/7 → 5/7|0.386|7|6|9|
|quality-repeat|7|4/7 → 4/7|5/7 → 5/7|0.386|7|6|9|
|browser-witness|5|5/5 → 5/5|5/5 → 5/5|1.000|7|3|3|
|browser-repeat|5|5/5 → 5/5|5/5 → 5/5|1.000|7|3|3|
|review-primary|5|4/5 → 5/5|4/5 → 5/5|0.600 → 0.800|6|9|11|
|review-repeat|5|4/5 → 5/5|4/5 → 5/5|0.600 → 0.800|6|9|11|
|dispatch-primary|4|0/4 → 3/4|0/4 → 3/4|0.000 → 0.625|6|0 → 3|0 → 4|
|dispatch-repeat|4|0/4 → 3/4|0/4 → 3/4|0.000 → 0.625|6|0 → 3|0 → 4|

## 覆盖、未知与运行

路径列逐阶段统计检测到的路径。特定登记和回调是否连续由逐阶段对象身份单独核对。候选仅覆盖筛入家族的末次关闭新增实例。组外对象总量未枚举。报告标记为 incomplete 时，其名次只对已抽样范围有效。耗时为各 CLI 子进程墙钟毫秒之和。

|采集|成对产出 / 标记 incomplete|正目标入选|正目标有路径，末次关闭 R4 → R6|正目标有路径，复查 R4 → R6|抽样对象|遗漏组 / 入选组内遗漏数|未知对象 R4 → R6|异常 unknown（两版）|耗时 ms，R4 → R6|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|quality-v1|14/14 / 2|7/7|5|5|245|11 / 547|204|14/14|14892 → 14972|
|quality-repeat|14/14 / 2|7/7|5|5|245|11 / 547|204|14/14|13986 → 13953|
|browser-witness|12/12 / 2|5/5|5|5|246|11 / 547|223|12/12|13175 → 13211|
|browser-repeat|12/12 / 2|5/5|5|5|246|11 / 547|223|12/12|13407 → 13437|
|review-primary|9/9 / 2|5/5|4 → 5|4 → 5|149|0 / 16|123 → 119|9/9|9832 → 9922|
|review-repeat|9/9 / 2|5/5|4 → 5|4 → 5|149|0 / 16|122 → 118|9/9|9899 → 9969|
|dispatch-primary|9/9 / 5|4/4|0 → 3|0 → 3|175|0 / 69|169 → 154|9/9|10867 → 11011|
|dispatch-repeat|9/9 / 5|4/4|0 → 3|0 → 3|175|0 / 69|169 → 154|9/9|11001 → 11149|

## 官方 MemLab 默认聚类

MemLab 2.0.6 在同批快照的 baseline、target、followup 三点上产生代表路径。Memory Lab 使用 baseline、各次关闭及 followup。两者共享采集和对象身份。下表逐正目标统计代表端点和路径成员，均无可比较的对象名次。

|采集|产出 / 案例|聚类|可评分正标签|命中代表端点|进入代表路径|端点未知 / 路径成员未知|耗时 ms|
|---|---:|---:|---:|---:|---:|---:|---:|
|quality-v1|14/14|4|7|0|2|0 / 0|30496|
|quality-repeat|14/14|4|7|0|2|0 / 0|19088|
|browser-witness|12/12|4|5|0|2|0 / 0|17237|
|browser-repeat|12/12|4|5|0|2|0 / 0|17350|
|review-primary|9/9|0|5|0|0|0 / 0|13630|
|review-repeat|9/9|0|5|0|0|0 / 0|13815|
|dispatch-primary|9/9|0|4|0|0|0 / 0|13539|
|dispatch-repeat|9/9|0|4|0|0|0 / 0|13986|

## 逐案、逐目标

每个正标签的分母为 1。末次关闭→复查使用 1 表示观测到应用回调路径，0 表示未得到该见证。案例有多个标签时逐个列出。审查数只在整案为负时给出，其他列中的“负”可为混合案例内的选择性释放对照。

### quality-v1

冻结 SHA-256 为 `0af4b180d5c88ee467c62933fae06fbcaf1b28c38ef6c0cafc9681efbd1e098b`。

|案例 / 标签|目标|R4 名次|R6 名次|Δ Hit@3 / @10|R4 → R6 状态|R6 原因|R6 分派路径，关闭→复查|负例需审查，前三 / 前十 R4 → R6|MemLab 端点 / 在路径上|
|---|---|---:|---:|---|---|---|---:|---|---|
|A01 / 1 (@61245)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|A02 / 1 (@61245)|正|2|2|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|A03 / 1 (@61245)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|A04 / 1 (@61245)|负|1|1|—|ranked|persistent-retention-lead|0 → 0|3/4|否 / 否|
|B01 / 1 (@61245)|正|2|2|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|B02 / 1 (@61245)|正|2|2|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|B03 / 1 (@75813)|正|5 [5–6]|5 [5–6]|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|B04 / 1 (@61245)|负|—|—|—|absent-at-final|absent-at-followup|0 → 0|0/0|否 / 否|
|B05 / 1 (@61245)|负|2|2|—|ranked|persistent-retention-lead|0 → 0|3/5|否 / 否|
|B06 / 1 (@61245)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|C01 / 1 (@227351)|正|—|—|0 / 0|selected-unranked|no-supported-strong-path|0 → 0|—|否 / 是|
|C02 / 1 (@230561)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|C03 / 1 (@111651)|正|—|—|0 / 0|selected-unranked|no-supported-strong-path|0 → 0|—|否 / 是|
|C04 / 1 (@111631)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|

### quality-repeat

冻结 SHA-256 为 `6f54257bdd16460748cfdf1b8e337d8429cb6821242e9ac9137172204b58b0a5`。

|案例 / 标签|目标|R4 名次|R6 名次|Δ Hit@3 / @10|R4 → R6 状态|R6 原因|R6 分派路径，关闭→复查|负例需审查，前三 / 前十 R4 → R6|MemLab 端点 / 在路径上|
|---|---|---:|---:|---|---|---|---:|---|---|
|A01 / 1 (@61251)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|A02 / 1 (@61245)|正|2|2|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|A03 / 1 (@61245)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|A04 / 1 (@61245)|负|1|1|—|ranked|persistent-retention-lead|0 → 0|3/4|否 / 否|
|B01 / 1 (@61245)|正|2|2|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|B02 / 1 (@61245)|正|2|2|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|B03 / 1 (@75813)|正|5 [5–6]|5 [5–6]|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|B04 / 1 (@61245)|负|—|—|—|absent-at-final|absent-at-followup|0 → 0|0/0|否 / 否|
|B05 / 1 (@61245)|负|2|2|—|ranked|persistent-retention-lead|0 → 0|3/5|否 / 否|
|B06 / 1 (@61245)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|C01 / 1 (@227351)|正|—|—|0 / 0|selected-unranked|no-supported-strong-path|0 → 0|—|否 / 是|
|C02 / 1 (@230345)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|C03 / 1 (@111651)|正|—|—|0 / 0|selected-unranked|no-supported-strong-path|0 → 0|—|否 / 是|
|C04 / 1 (@111629)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|

### browser-witness

冻结 SHA-256 为 `80a757461b623fb520b4118728cf1a8ccdcc2712e53ae36f743283d0102d528d`。

|案例 / 标签|目标|R4 名次|R6 名次|Δ Hit@3 / @10|R4 → R6 状态|R6 原因|R6 分派路径，关闭→复查|负例需审查，前三 / 前十 R4 → R6|MemLab 端点 / 在路径上|
|---|---|---:|---:|---|---|---|---:|---|---|
|C01 / 1 (@280553)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 是|
|C02 / 1 (@284151)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|C03 / 1 (@130523)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 是|
|C04 / 1 (@130503)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|D01 / 1 (@68549)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|D02 / 1 (@68549)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|D03 / 1 (@68569)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|D04 / 1 (@68569)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|D05 / 1 (@68549)|负|—|—|—|selected-unranked|followup-path-not-observed|0 → 0|3/3|否 / 否|
|D06 / 1 (@68547)|负|—|—|—|selected-unranked|holder-growth-not-sustained|0 → 0|0/0|否 / 否|
|H01 / 1 (@71783)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|H02 / 1 (@71729)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|

### browser-repeat

冻结 SHA-256 为 `9e0f53a784d10f9446424728d695a5c244eea7d67e6d3f9dccb4522e0889fb4a`。

|案例 / 标签|目标|R4 名次|R6 名次|Δ Hit@3 / @10|R4 → R6 状态|R6 原因|R6 分派路径，关闭→复查|负例需审查，前三 / 前十 R4 → R6|MemLab 端点 / 在路径上|
|---|---|---:|---:|---|---|---|---:|---|---|
|C01 / 1 (@280561)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 是|
|C02 / 1 (@281951)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|C03 / 1 (@130523)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 是|
|C04 / 1 (@130501)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|D01 / 1 (@68549)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|D02 / 1 (@68549)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|D03 / 1 (@68569)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|D04 / 1 (@68569)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|D05 / 1 (@68549)|负|—|—|—|selected-unranked|followup-path-not-observed|0 → 0|3/3|否 / 否|
|D06 / 1 (@68547)|负|—|—|—|selected-unranked|holder-growth-not-sustained|0 → 0|0/0|否 / 否|
|H01 / 1 (@71783)|正|1|1|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|H02 / 1 (@71729)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|

### review-primary

冻结 SHA-256 为 `38e3b10b8410bd55ba8b990bfca1680653d3203847befb7ea42d5f93b73dd970`。

|案例 / 标签|目标|R4 名次|R6 名次|Δ Hit@3 / @10|R4 → R6 状态|R6 原因|R6 分派路径，关闭→复查|负例需审查，前三 / 前十 R4 → R6|MemLab 端点 / 在路径上|
|---|---|---:|---:|---|---|---|---:|---|---|
|F01 / 1 (@99137)|负|—|—|—|selected-unranked|followup-path-not-observed|0 → 0|3/3|否 / 否|
|F02 / 1 (@99095)|负|1|1|—|ranked|persistent-retention-lead|0 → 0|3/4|否 / 否|
|P01 / 1 (@99149)|正|2 [1–2]|2 [1–2]|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|P01 / 2 (@98943)|正|1 [1–2]|1 [1–2]|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|P02 / 1 (@99065)|正|2 [1–2]|2 [1–2]|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|P02 / 2 (@98859)|正|1 [1–2]|1 [1–2]|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|N01 / 1 (@99055)|负|—|—|—|selected-unranked|followup-path-not-observed|0 → 0|0/0|否 / 否|
|N02 / 1 (@99087)|负|—|—|—|selected-unranked|holder-growth-not-sustained|0 → 0|0/0|否 / 否|
|N03 / 1 (@99119)|负|1|1|—|ranked|persistent-retention-lead|0 → 0|3/4|否 / 否|
|J01 / 1 (@122361)|正|—|1|1 / 1|selected-unranked → ranked|persistent-retention-lead|1 → 1|—|否 / 否|
|J02 / 1 (@122361)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|

### review-repeat

冻结 SHA-256 为 `5e44afeb7c12420dfd28bca4f361a34bc467f8970a5c92aa1be531dac9d2f849`。

|案例 / 标签|目标|R4 名次|R6 名次|Δ Hit@3 / @10|R4 → R6 状态|R6 原因|R6 分派路径，关闭→复查|负例需审查，前三 / 前十 R4 → R6|MemLab 端点 / 在路径上|
|---|---|---:|---:|---|---|---|---:|---|---|
|F01 / 1 (@99093)|负|—|—|—|selected-unranked|followup-path-not-observed|0 → 0|3/3|否 / 否|
|F02 / 1 (@99095)|负|1|1|—|ranked|persistent-retention-lead|0 → 0|3/4|否 / 否|
|P01 / 1 (@99111)|正|2 [1–2]|2 [1–2]|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|P01 / 2 (@98903)|正|1 [1–2]|1 [1–2]|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|P02 / 1 (@99065)|正|2 [1–2]|2 [1–2]|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|P02 / 2 (@98859)|正|1 [1–2]|1 [1–2]|0 / 0|ranked|persistent-retention-lead|0 → 0|—|否 / 否|
|N01 / 1 (@99055)|负|—|—|—|selected-unranked|followup-path-not-observed|0 → 0|0/0|否 / 否|
|N02 / 1 (@99087)|负|—|—|—|selected-unranked|holder-growth-not-sustained|0 → 0|0/0|否 / 否|
|N03 / 1 (@99095)|负|1|1|—|ranked|persistent-retention-lead|0 → 0|3/4|否 / 否|
|J01 / 1 (@122361)|正|—|1|1 / 1|selected-unranked → ranked|persistent-retention-lead|1 → 1|—|否 / 否|
|J02 / 1 (@122361)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|

### dispatch-primary

冻结 SHA-256 为 `710a17ea553a538f9793b07de8b44e3292490323899279aff5fa8cb4377a151b`。

|案例 / 标签|目标|R4 名次|R6 名次|Δ Hit@3 / @10|R4 → R6 状态|R6 原因|R6 分派路径，关闭→复查|负例需审查，前三 / 前十 R4 → R6|MemLab 端点 / 在路径上|
|---|---|---:|---:|---|---|---|---:|---|---|
|H01 / 1 (@122615)|正|—|2 [1–2]|1 / 1|selected-unranked → ranked|persistent-retention-lead|1 → 1|—|否 / 否|
|H01 / 2 (@122345)|正|—|1 [1–2]|1 / 1|selected-unranked → ranked|persistent-retention-lead|1 → 1|—|否 / 否|
|H02 / 1 (@122599)|负|—|—|—|selected-unranked|followup-path-not-observed|1 → 0|—|否 / 否|
|H02 / 2 (@122331)|正|—|1|1 / 1|selected-unranked → ranked|persistent-retention-lead|1 → 1|—|否 / 否|
|H03 / 1 (@122601)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|H03 / 2 (@122329)|负|—|—|—|absent-at-final|—|0 → 0|—|否 / 否|
|H04 / 1 (@122597)|负|—|—|—|selected-unranked|holder-growth-not-sustained|1 → 1|0/0|否 / 否|
|H04 / 2 (@122311)|负|—|—|—|selected-unranked|holder-growth-not-sustained|1 → 1|—|否 / 否|
|H05 / 1 (@122597)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|H05 / 2 (@122311)|负|—|—|—|absent-at-final|—|0 → 0|—|否 / 否|
|H06 / 1 (@122555)|负|—|1|—|selected-unranked → ranked|persistent-retention-lead|1 → 1|0/0 → 3/4|否 / 否|
|X01 / 1 (@99377)|负|—|—|—|absent-at-final|absent-at-followup|0 → 0|—|否 / 否|
|X01 / 2 (@99225)|正|—|—|0 / 0|selected-unranked|no-supported-strong-path|0 → 0|—|否 / 否|
|X02 / 1 (@99377)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|X02 / 2 (@99225)|负|—|—|—|absent-at-final|—|0 → 0|—|否 / 否|
|X03 / 1 (@99373)|负|—|—|—|selected-unranked|no-supported-strong-path|0 → 0|0/0|否 / 否|
|X03 / 2 (@99229)|负|—|—|—|selected-unranked|no-supported-strong-path|0 → 0|—|否 / 否|

### dispatch-repeat

冻结 SHA-256 为 `6e262bdc690f94751f7977b8003fce4ea59cda7c7a599c370ab777c41a604d21`。

|案例 / 标签|目标|R4 名次|R6 名次|Δ Hit@3 / @10|R4 → R6 状态|R6 原因|R6 分派路径，关闭→复查|负例需审查，前三 / 前十 R4 → R6|MemLab 端点 / 在路径上|
|---|---|---:|---:|---|---|---|---:|---|---|
|H01 / 1 (@122615)|正|—|2 [1–2]|1 / 1|selected-unranked → ranked|persistent-retention-lead|1 → 1|—|否 / 否|
|H01 / 2 (@122345)|正|—|1 [1–2]|1 / 1|selected-unranked → ranked|persistent-retention-lead|1 → 1|—|否 / 否|
|H02 / 1 (@122599)|负|—|—|—|selected-unranked|followup-path-not-observed|1 → 0|—|否 / 否|
|H02 / 2 (@122331)|正|—|1|1 / 1|selected-unranked → ranked|persistent-retention-lead|1 → 1|—|否 / 否|
|H03 / 1 (@122695)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|H03 / 2 (@122391)|负|—|—|—|absent-at-final|—|0 → 0|—|否 / 否|
|H04 / 1 (@122597)|负|—|—|—|selected-unranked|holder-growth-not-sustained|1 → 1|0/0|否 / 否|
|H04 / 2 (@122311)|负|—|—|—|selected-unranked|holder-growth-not-sustained|1 → 1|—|否 / 否|
|H05 / 1 (@122597)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|H05 / 2 (@122311)|负|—|—|—|absent-at-final|—|0 → 0|—|否 / 否|
|H06 / 1 (@122555)|负|—|1|—|selected-unranked → ranked|persistent-retention-lead|1 → 1|0/0 → 3/4|否 / 否|
|X01 / 1 (@99377)|负|—|—|—|absent-at-final|absent-at-followup|0 → 0|—|否 / 否|
|X01 / 2 (@99225)|正|—|—|0 / 0|selected-unranked|no-supported-strong-path|0 → 0|—|否 / 否|
|X02 / 1 (@99377)|负|—|—|—|absent-at-final|—|0 → 0|0/0|否 / 否|
|X02 / 2 (@99225)|负|—|—|—|absent-at-final|—|0 → 0|—|否 / 否|
|X03 / 1 (@99373)|负|—|—|—|selected-unranked|no-supported-strong-path|0 → 0|0/0|否 / 否|
|X03 / 2 (@99229)|负|—|—|—|selected-unranked|no-supported-strong-path|0 → 0|—|否 / 否|

原始调用参数、未精简的报告和资源数据保存在本机 runs 中。机器可读对照含每例每个对象标签、命中分子分母、同分区间、阶段路径、预算、运行状态和耗时。[完整指标](results.json) 与 [保护性对照](guard-results.json)
