# R5 对象、审查组与展开成本

生产结论 **retain-R4**。同一采集两种视图共享 R4 的对象排序。每个组最多分配给一个独立标注的业务生命周期，同组内的多个标注对象单列为展开命中。每份复采独立计分。

| 输入／划分 | 正例案／标注原因／负例 | 首目标 Hit@3／10、MRR | 独立原因 Hit@3／10、MRR | 负例对象前三／前十 | 负例组前三／前十 | 前三／前十组展开对象 |
|---|---:|---|---|---|---|---|
| quality-v1 / all | 7/7/7 | 4/5，0.386 → 4/5，0.386 | 4/5，0.386 → 4/5，0.386 | 6/9 | 6/9 | 6/9 |
| quality-repeat / all | 7/7/7 | 4/5，0.386 → 4/5，0.386 | 4/5，0.386 → 4/5，0.386 | 6/9 | 6/9 | 6/9 |
| browser-witness / all | 5/5/7 | 5/5，1.000 → 5/5，1.000 | 5/5，1.000 → 5/5，1.000 | 3/3 | 3/3 | 3/3 |
| browser-repeat / all | 5/5/7 | 5/5，1.000 → 5/5，1.000 | 5/5，1.000 → 5/5，1.000 | 3/3 | 3/3 | 3/3 |
| review-primary / all | 3/5/6 | 2/2，0.667 → 2/2，0.667 | 4/4，0.600 → 4/4，0.600 | 9/11 | 5/5 | 11/11 |
| review-primary / holdout | 3/5/4 | 2/2，0.667 → 2/2，0.667 | 4/4，0.600 → 4/4，0.600 | 3/4 | 1/1 | 4/4 |
| review-repeat / all | 3/5/6 | 2/2，0.667 → 2/2，0.667 | 4/4，0.600 → 4/4，0.600 | 9/11 | 5/5 | 11/11 |
| review-repeat / holdout | 3/5/4 | 2/2，0.667 → 2/2，0.667 | 4/4，0.600 → 4/4，0.600 | 3/4 | 1/1 | 4/4 |

## quality-v1

清单 `0af4b180d5c88ee467c62933fae06fbcaf1b28c38ef6c0cafc9681efbd1e098b`。实际输出 14/14。R4 候选 CLI 共 14402 ms，附加分组共 21 ms。实际抽样 245/896，其中 204 个对象未能定序。遗漏 11 个组，入选组内遗漏 547 个对象。异常 unknown 14/14。

| 案例 | 划分 | 正例目标名次 对象 → 组 | 前三可独立分配原因 对象 → 组 | 负例审查 对象 → 组 → 展开（前三／前十） | 折叠子项 | 目标状态 |
|---|---|---|---|---|---:|---|
| A01 | dev | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| A02 | dev | 2 → 2 | 1/1 → 1/1 | — | 0 | ranked |
| A03 | dev | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| A04 | dev | — | — | 3/4 → 3/4 → 3/4 | 0 | ranked |
| B01 | holdout | 2 → 2 | 1/1 → 1/1 | — | 0 | ranked |
| B02 | holdout | 2 → 2 | 1/1 → 1/1 | — | 0 | ranked |
| B03 | holdout | 5 → 5 | 0/1 → 0/1 | — | 0 | ranked |
| B04 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| B05 | holdout | — | — | 3/5 → 3/5 → 3/5 | 0 | ranked |
| B06 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| C01 | holdout | 未中 → 未中 | 0/1 → 0/1 | — | 0 | no-supported-strong-path |
| C02 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| C03 | holdout | 未中 → 未中 | 0/1 → 0/1 | — | 0 | no-supported-strong-path |
| C04 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |

## quality-repeat

清单 `6f54257bdd16460748cfdf1b8e337d8429cb6821242e9ac9137172204b58b0a5`。实际输出 14/14。R4 候选 CLI 共 14929 ms，附加分组共 24 ms。实际抽样 245/896，其中 204 个对象未能定序。遗漏 11 个组，入选组内遗漏 547 个对象。异常 unknown 14/14。

| 案例 | 划分 | 正例目标名次 对象 → 组 | 前三可独立分配原因 对象 → 组 | 负例审查 对象 → 组 → 展开（前三／前十） | 折叠子项 | 目标状态 |
|---|---|---|---|---|---:|---|
| A01 | dev | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| A02 | dev | 2 → 2 | 1/1 → 1/1 | — | 0 | ranked |
| A03 | dev | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| A04 | dev | — | — | 3/4 → 3/4 → 3/4 | 0 | ranked |
| B01 | holdout | 2 → 2 | 1/1 → 1/1 | — | 0 | ranked |
| B02 | holdout | 2 → 2 | 1/1 → 1/1 | — | 0 | ranked |
| B03 | holdout | 5 → 5 | 0/1 → 0/1 | — | 0 | ranked |
| B04 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| B05 | holdout | — | — | 3/5 → 3/5 → 3/5 | 0 | ranked |
| B06 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| C01 | holdout | 未中 → 未中 | 0/1 → 0/1 | — | 0 | no-supported-strong-path |
| C02 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| C03 | holdout | 未中 → 未中 | 0/1 → 0/1 | — | 0 | no-supported-strong-path |
| C04 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |

## browser-witness

清单 `80a757461b623fb520b4118728cf1a8ccdcc2712e53ae36f743283d0102d528d`。实际输出 12/12。R4 候选 CLI 共 13854 ms，附加分组共 19 ms。实际抽样 246/768，其中 223 个对象未能定序。遗漏 11 个组，入选组内遗漏 547 个对象。异常 unknown 12/12。

| 案例 | 划分 | 正例目标名次 对象 → 组 | 前三可独立分配原因 对象 → 组 | 负例审查 对象 → 组 → 展开（前三／前十） | 折叠子项 | 目标状态 |
|---|---|---|---|---|---:|---|
| C01 | known | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| C02 | known | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| C03 | known | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| C04 | known | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| D01 | development | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| D02 | development | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| D03 | development | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| D04 | development | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| D05 | development | — | — | 3/3 → 3/3 → 3/3 | 0 | followup-path-not-observed |
| D06 | development | — | — | 0/0 → 0/0 → 0/0 | 0 | holder-growth-not-sustained |
| H01 | holdout | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| H02 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |

## browser-repeat

清单 `9e0f53a784d10f9446424728d695a5c244eea7d67e6d3f9dccb4522e0889fb4a`。实际输出 12/12。R4 候选 CLI 共 13600 ms，附加分组共 18 ms。实际抽样 246/768，其中 223 个对象未能定序。遗漏 11 个组，入选组内遗漏 547 个对象。异常 unknown 12/12。

| 案例 | 划分 | 正例目标名次 对象 → 组 | 前三可独立分配原因 对象 → 组 | 负例审查 对象 → 组 → 展开（前三／前十） | 折叠子项 | 目标状态 |
|---|---|---|---|---|---:|---|
| C01 | known | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| C02 | known | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| C03 | known | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| C04 | known | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| D01 | development | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| D02 | development | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| D03 | development | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| D04 | development | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
| D05 | development | — | — | 3/3 → 3/3 → 3/3 | 0 | followup-path-not-observed |
| D06 | development | — | — | 0/0 → 0/0 → 0/0 | 0 | holder-growth-not-sustained |
| H01 | holdout | 1 → 1 | 1/1 → 1/1 | — | 0 | ranked |
| H02 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |

## review-primary

清单 `38e3b10b8410bd55ba8b990bfca1680653d3203847befb7ea42d5f93b73dd970`。实际输出 9/9。R4 候选 CLI 共 10026 ms，附加分组共 235 ms。实际抽样 149/576，其中 123 个对象未能定序。遗漏 0 个组，入选组内遗漏 16 个对象。异常 unknown 9/9。

| 案例 | 划分 | 正例目标名次 对象 → 组 | 前三可独立分配原因 对象 → 组 | 负例审查 对象 → 组 → 展开（前三／前十） | 折叠子项 | 目标状态 |
|---|---|---|---|---|---:|---|
| F01 | development | — | — | 3/3 → 3/3 → 3/3 | 0 | followup-path-not-observed |
| F02 | development | — | — | 3/4 → 1/1 → 4/4 | 3 | ranked |
| P01 | holdout | 2、1 → 2、1 | 2/2 → 2/2 | — | 5 | ranked、ranked |
| P02 | holdout | 2、1 → 2、1 | 2/2 → 2/2 | — | 0 | ranked、ranked |
| N01 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | followup-path-not-observed |
| N02 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | holder-growth-not-sustained |
| N03 | holdout | — | — | 3/4 → 1/1 → 4/4 | 3 | ranked |
| J01 | holdout | 未中 → 未中 | 0/1 → 0/1 | — | 0 | no-supported-strong-path |
| J02 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |

## review-repeat

清单 `5e44afeb7c12420dfd28bca4f361a34bc467f8970a5c92aa1be531dac9d2f849`。实际输出 9/9。R4 候选 CLI 共 10526 ms，附加分组共 261 ms。实际抽样 149/576，其中 122 个对象未能定序。遗漏 0 个组，入选组内遗漏 16 个对象。异常 unknown 9/9。

| 案例 | 划分 | 正例目标名次 对象 → 组 | 前三可独立分配原因 对象 → 组 | 负例审查 对象 → 组 → 展开（前三／前十） | 折叠子项 | 目标状态 |
|---|---|---|---|---|---:|---|
| F01 | development | — | — | 3/3 → 3/3 → 3/3 | 0 | followup-path-not-observed |
| F02 | development | — | — | 3/4 → 1/1 → 4/4 | 3 | ranked |
| P01 | holdout | 2、1 → 2、1 | 2/2 → 2/2 | — | 5 | ranked、ranked |
| P02 | holdout | 2、1 → 2、1 | 2/2 → 2/2 | — | 0 | ranked、ranked |
| N01 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | followup-path-not-observed |
| N02 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | holder-growth-not-sustained |
| N03 | holdout | — | — | 3/4 → 1/1 → 4/4 | 3 | ranked |
| J01 | holdout | 未中 → 未中 | 0/1 → 0/1 | — | 0 | no-supported-strong-path |
| J02 | holdout | — | — | 0/0 → 0/0 → 0/0 | 0 | absent-at-final |
