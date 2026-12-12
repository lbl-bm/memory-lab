# 同三堆评测与 provider 迁移

[结论与指标](REPORT.md) · [事前口径](PLAN.md) · [补充的等量语义对照](FILTER-PLAN.md) · [准盲迁移口径](../provider-transfer/PLAN.md) · [原五点实验](../collaboration/README.md)

## 先离线核对

在仓库根目录执行。仅需 Node 内置模块。脚本会核对保存的 SHA-256、118 份小型证据、十组三堆、12 次附加筛选、冻结的迁移代码与逐次注销结果。它没有从摘要重建原始堆的能力。

```sh
node experiments/triplet/verify.mjs
node experiments/collaboration/verify.mjs
```

[证据文件](evidence.json.gz) 是 gzip 压缩的 JSON 字典。键的第一段为 0 时对应编辑器，1 时对应 provider。每个 input 的编号见 [编辑器结果](results.json) 和 [provider 结果](../provider-transfer/results.json)。通用入口被拒时只留状态和错误。Meta 保留原始 `leaks.txt`，三堆适配器保留原始 `screen.json`。还包含三点时间线、观测记录、过滤决策及冻结身份标签。以下命令读取第一组的 Meta 非默认筛选输出。

```sh
node -e "const fs=require('node:fs'),z=require('node:zlib'); console.log(JSON.parse(z.gunzipSync(fs.readFileSync('experiments/triplet/evidence.json.gz')))['0/input-0/meta-all-js.txt'])"
```

## 从采集开始复跑

使用 Node 24.22.3 和 pnpm 11.25.0。安装阶段需能读取公开 npm 包。所有测量都在本机执行，关闭 WebSocket 连接，不需要外部协作服务、浏览器或模型 API。根目录、协作和迁移实验各有锁文件。以下命令按 Bash 编写，使用仓库内忽略的 pnpm 存储。

```sh
set -eo pipefail
STORE="$PWD/runs/pnpm-store"
pnpm install --frozen-lockfile --ignore-scripts --store-dir "$STORE"
pnpm --dir experiments/collaboration install --frozen-lockfile --ignore-scripts --store-dir "$STORE"
pnpm --dir experiments/provider-transfer install --frozen-lockfile --ignore-scripts --store-dir "$STORE"
pnpm run check
pnpm test
```

以下先重建两组旧五点采集以复查关闭时机，再采集主实验。每个运行目录的绝对路径是命令首行，`sed` 会等待进程完成后再继续。若只跑挂载目标的主实验，可直接运行 `D=$(node experiments/triplet/collect.mjs)` 省去两组旧采集。

```sh
SHARED=$(pnpm --silent --dir experiments/collaboration benchmark | sed -n '1p')
SLOT=$(pnpm --silent --dir experiments/collaboration benchmark:slots | sed -n '1p')
D=$(node experiments/triplet/collect.mjs "$SHARED" "$SLOT")
A=$(node experiments/triplet/run.mjs "$D" | sed -n '1p')
node experiments/triplet/score.mjs "$A"
echo "$A/results.json"
```

每个 input 下的 `series.json` 和 `owners.json` 只包含这三点。程序在每个进程前后核对原始字节 SHA-256。在所有分析进程结束后独立评分。单独调用某一臂时，三个堆的路径以该 input 内的时间线为准。编辑器挂载主实验示例如下。原生 `candidates` 两行预计返回 1，需单独执行以查看拒绝原因。

```sh
I="$D/input-0"
OUT=$(mktemp -d "$PWD/runs/one-XXXXXX")
node experiments/triplet/screen.mjs "$I/series.json" "$OUT/base.json"
node experiments/triplet/screen.mjs "$I/series.json" "$OUT/owner.json" --ownership "$I/owners.json"
node --expose-gc --max-old-space-size=4096 --import ./experiments/triplet/terminal.mjs node_modules/memlab/bin/memlab find-leaks --baseline "$I/baseline-0.heapsnapshot" --target "$I/target-3.heapsnapshot" --final "$I/followup-3.heapsnapshot" --work-dir "$OUT/meta" --trace-all-objects=selected-js-objects
node src/cli.mjs candidates --series "$I/series.json" --output "$OUT"
node src/cli.mjs candidates --series "$I/series.json" --ownership "$I/owners.json" --output "$OUT"
```

### 迁移和补充筛选

未修版会先写 `prediction.json` 和 `prediction-seal.json`，再逐条干预。下一步会验证脚本和预测未变才运行修复包。打开已公开答案后的复跑只能复核，无法重现第一次看答案前的认知状态。

```sh
P=$(node experiments/provider-transfer/run.mjs before | sed -n '1p')
cat "$P/input-0/prediction.json"
node experiments/provider-transfer/run.mjs after "$P"
node experiments/provider-transfer/replay.mjs "$P"
B=$(node experiments/triplet/run.mjs "$P" | sed -n '1p')
node experiments/triplet/score.mjs "$B"
C=$(node experiments/triplet/filter-run.mjs "$D" "$P" | sed -n '1p')
node experiments/triplet/pack-evidence.mjs "$A" "$B" "$C" "$C/evidence.json.gz"
echo "$A/results.json" "$B/results.json" "$C/results.json"
```

`filter-run.mjs` 调用官方的 `--leak-filter` 扩展点。插件按观察文件构造筛选，不读评分标签。迁移中的 `--worker` 只输出对应的预测，如 `node experiments/provider-transfer/replay.mjs "$P/input-0" --worker`。输出时长、对象 ID、采样簇数和顺序会变。上述命令均新建运行目录，仓库内保存的结果保持不变。原始堆只应留在本地。
