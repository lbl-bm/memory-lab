import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const [oldFile, newFile, memlabFile, destination] = process.argv.slice(2);
if (!destination) throw Error('Expected OLD.json NEW.json MEMLAB.json NEW_OUTPUT');
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const [old, next, memlab] = await Promise.all([oldFile, newFile, memlabFile].map(read));
const plan = await read(new URL('./plan.json', import.meta.url));
assert.equal(old.engine, plan.baseline);
assert.equal(memlab.engine, 'memlab');
for (const result of [old, next, memlab]) {
  assert.equal(result.manifestSha256, old.manifestSha256);
  assert.deepEqual(result.rows.map(row => row.id), plan.cases.map(row => row.id));
}
const cases = plan.cases.map((spec, i) => ({ ...spec, old: old.rows[i], next: next.rows[i], memlab: memlab.rows[i] }));
const produced = row => row.run === 'produced';
const paired = row => produced(row.old) && produced(row.next);
const sum = values => values.reduce((total, value) => total + value, 0);
const count = (rows, predicate) => rows.filter(predicate).length;
function stats(rows, key) {
  const valid = rows.filter(paired), pos = valid.filter(s => s.positive).map(s => s[key]);
  const neg = valid.filter(s => !s.positive).map(s => s[key]), all = valid.map(s => s[key]);
  return { planned: rows.length, paired: valid.length, positives: pos.length, negatives: neg.length,
    hit3: count(pos, r => r.rank !== null && r.rank <= 3), hit10: count(pos, r => r.rank !== null && r.rank <= 10),
    mrr: pos.length ? sum(pos.map(r => r.rank === null ? 0 : 1 / r.rank)) / pos.length : null,
    selectedTargets: count(pos, r => r.targetStage !== 'not-selected' && r.targetStage !== 'absent-at-final'),
    irrelevantTop3: sum(neg.map(r => r.irrelevantAt3)), irrelevantTop10: sum(neg.map(r => r.irrelevantAt10)),
    negativeAbnormalVerdicts: count(neg, r => r.anomaly === 'abnormal'), unknownAnomaly: count(all, r => r.anomaly === 'unknown'),
    unknownRanking: count(all, r => r.rankStatus === 'unknown'), unknownRows: sum(all.map(r => r.unknownRows)),
    inspectedRows: sum(all.map(r => r.inspected)), totalMs: sum(all.map(r => r.ms)) };
}
const subsets = { all: cases, dev: cases.filter(s => s.split === 'dev'), holdout: cases.filter(s => s.split === 'holdout'),
  synthetic: cases.filter(s => s.kind === 'synthetic'), publicLibraries: cases.filter(s => s.kind === 'real-library') };
const totals = Object.fromEntries(Object.entries(subsets).map(([key, subset]) => [key, { old: stats(subset, 'old'), next: stats(subset, 'next') }]));
const receipt = { baseline: old.engine, newAlgorithm: next.engine, memlab: memlab.memlabVersion, browser: next.browser, node: next.node,
  manifestSha256: old.manifestSha256, totals, cases };
const shown = x => x ?? '—';
const position = r => produced(r) ? r.rank ?? (r.targetStage === 'not-selected' ? '未入选' : '未入榜') : r.run;
const rr = r => produced(r) && r.rank ? 1 / r.rank : 0;
const hit = (r, k) => Number(r.rank != null && r.rank <= k);
const signed = n => n > 0 ? '+' + n : String(n);
const mrrText = (a, b) => a === null || b === null ? '不可比' : a.toFixed(3) + '→' + b.toFixed(3) + ' (' + signed(Number((b - a).toFixed(3))) + ')';
const lines = ['# 固定快照上的保留线索排序', '',
  '输入摘要 `' + old.manifestSha256 + '`。Node ' + next.node + '，Chromium ' + next.browser + '，MemLab ' + memlab.memlabVersion + '。', '',
  '旧排序 `' + old.engine + '`，新排序 `' + next.engine + '`。每个正例指定一个操作进行中独立读取的对象。已产出报告的未入选、未入榜对象在 MRR 中计零。运行失败与缺少产出单列。', '',
  '| 集合 | 可比/计划 | 正例 | Hit@3 旧→新 | Hit@10 旧→新 | MRR 旧→新（差值） | 负例 | 无关 Top3 旧→新 | 无关 Top10 旧→新 |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|'];
for (const [key, { old: a, next: b }] of Object.entries(totals)) {
  lines.push('| ' + [key, b.paired + '/' + b.planned, b.positives, a.hit3 + '→' + b.hit3, a.hit10 + '→' + b.hit10,
    mrrText(a.mrr, b.mrr),
    b.negatives, a.irrelevantTop3 + '→' + b.irrelevantTop3, a.irrelevantTop10 + '→' + b.irrelevantTop10].join(' | ') + ' |');
}
lines.push('', '每个正例的命中分母为 1，Δ 列依次是 Hit@3、Hit@10 和倒数名次的变化。负例列记录这些正常操作在前三、前十条探索线索中占了几个位置。', '',
  '| 案例 | 数据/集合 | 独立标签 | 首个正确对象旧→新 | Δ3 / Δ10 / ΔRR | 正常线索@3 旧→新 | 正常线索@10 旧→新 | MemLab 聚类数 / 标签对象 | 旧/新/MemLab 毫秒 |',
  '|---|---|---|---|---|---|---|---|---|');
for (const c of cases) {
  const a = c.old, b = c.next, m = c.memlab;
  const delta = c.positive && paired(c) ? [signed(hit(b, 3) - hit(a, 3)), signed(hit(b, 10) - hit(a, 10)), signed(Number((rr(b) - rr(a)).toFixed(3)))].join(' / ') : '—';
  const mm = produced(m) ? m.clusters + ' / ' + (m.endpoint === 'present' ? '代表端点命中' : m.endpoint === 'unreadable-output' ? '无法解码全部代表端点' : m.onTrace ? '仅在路径中' : '未见于代表路径') : m.run;
  lines.push('| ' + [c.id + ' ' + c.workload, c.kind + '/' + c.split, c.positive ? '正例 1' : '负例', c.positive ? position(a) + '→' + position(b) : '—',
    delta, c.positive ? '—' : shown(a.irrelevantAt3) + '→' + shown(b.irrelevantAt3), c.positive ? '—' : shown(a.irrelevantAt10) + '→' + shown(b.irrelevantAt10),
    mm, [a.ms, b.ms, m.ms].map(shown).join(' / ')].join(' | ') + ' |');
}
const a = totals.all.old, b = totals.all.next;
lines.push('', '正例目标进入候选样本 ' + a.selectedTargets + '/' + a.positives + '→' + b.selectedTargets + '/' + b.positives +
  '。异常判定 unknown ' + a.unknownAnomaly + '/' + a.paired + '→' + b.unknownAnomaly + '/' + b.paired +
  '。负例异常误报 ' + a.negativeAbnormalVerdicts + '/' + a.negatives + '→' + b.negativeAbnormalVerdicts + '/' + b.negatives +
  '。检查行中证据不足 ' + a.unknownRows + '/' + a.inspectedRows + '→' + b.unknownRows + '/' + b.inspectedRows + '。');
lines.push('', '## 采样与判定', '', '| 案例 | 旧/新执行 | 已检查 旧/新 | 遗漏组/已选组内遗漏对象（旧→新） | 行级 unknown 旧/新 | 排序状态 旧→新 | 异常状态 旧→新 |',
  '|---|---|---:|---|---:|---|---|');
for (const { id, old: a, next: b } of cases) {
  lines.push('| ' + [id, [a.run, a.exit, b.run, b.exit].map(shown).join(' / '), [a.inspected, b.inspected].map(shown).join(' / '),
    [a.omittedGroups, a.omittedInstances].map(shown).join('/') + '→' + [b.omittedGroups, b.omittedInstances].map(shown).join('/'),
    [a.unknownRows, b.unknownRows].map(shown).join(' / '), [a.rankStatus, b.rankStatus].map(shown).join('→'), [a.anomaly, b.anomaly].map(shown).join('→')].join(' | ') + ' |');
}
lines.push('', '最多选 16 组，每组 8 个对象，总计 64 个。未选组中的对象数未枚举。默认 MemLab 使用同一采集中的基线、挂载目标和复查三帧，返回聚类的代表持有路径。表中只报告代表端点、路径中间位置及聚类覆盖。两版排序均读取基线、五次关闭与复查，指标限定于对象次序。', '');
const out = resolve(destination);
await mkdir(out);
await writeFile(join(out, 'comparison.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
await writeFile(join(out, 'comparison.md'), lines.join('\n'), { flag: 'wx' });
console.log(JSON.stringify(totals));
