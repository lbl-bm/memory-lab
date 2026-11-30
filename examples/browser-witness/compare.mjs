import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [current, historical, destination] = process.argv.slice(2).map(p => resolve(p));
const read = async p => JSON.parse(await readFile(p, 'utf8'));
const get = (folder, run) => read(join(folder, run, 'results.json'));
const summ = (rows, f) => rows.reduce((s, row) => s + (f(row) ?? 0), 0);
const fraction = (n,d) => d ? n / d : null;
function metrics(rows) {
  const ok = rows.filter(r => r.run === 'produced'), pos = ok.filter(r => r.positive), neg = ok.filter(r => !r.positive);
  const meanRR = pick => fraction(summ(pos, r => pick(r) ? 1 / pick(r) : 0), pos.length);
  return { scheduled: rows.length, produced: ok.length, failures: rows.filter(r => r.run !== 'produced').map(r => [r.id,r.run]),
    positives: pos.length, selectedPositives: pos.filter(r => ['ranked','selected-unranked'].includes(r.targetStage)).length,
    rankedPositives: pos.filter(r => r.rank !== null).length,
    hit3: pos.filter(r => r.rank && r.rank <= 3).length, hit10: pos.filter(r => r.rank && r.rank <= 10).length, mrr: meanRR(r => r.rank),
    robustHit3: pos.filter(r => r.interval && r.interval[1] <= 3).length, robustHit10: pos.filter(r => r.interval && r.interval[1] <= 10).length,
    robustMrr: meanRR(r => r.interval?.[1]), negatives: neg.length, review3: summ(neg,r => r.irrelevantAt3), review10: summ(neg,r => r.irrelevantAt10),
    anomalyUnknown: ok.filter(r => r.anomaly === 'unknown').length, abnormalNegatives: neg.filter(r => r.anomaly === 'abnormal').length,
    unknownRows: summ(ok,r => r.unknownRows), inspected: summ(ok,r => r.inspected), omittedGroups: summ(ok,r => r.omittedGroups),
    omittedInSelectedGroups: summ(ok,r => r.omittedInstances), instanceBudget: summ(ok,r => r.selectionBudget), elapsedMs: summ(rows,r => r.ms) };
}
const groups = [];
async function compare(id, old, fresh, official, ablation) {
  for (const run of [fresh, official, ...(ablation ? [ablation] : [])]) {
    assert.equal(old.manifestSha256, run.manifestSha256);
    assert.deepEqual(old.rows.map(r => r.id), run.rows.map(r => r.id));
  }
  const caseRows = old.rows.map((a,i) => {
    const b = fresh.rows[i], m = official.rows[i];
    if (a.run === 'produced' && b.run === 'produced') {
      assert.equal(a.labelId, b.labelId);
      assert.equal(a.inspected, b.inspected);
      assert.equal(a.omittedGroups, b.omittedGroups);
    }
    return { id: a.id, before: a, after: b, memlab: m, ...(ablation ? { heapOnly: ablation.rows[i] } : {}) };
  });
  const historic = id.startsWith('history');
  const cuts = historic ? { all: () => true, 'R3-synthetic': r => r.kind === 'synthetic', 'known-libraries': r => r.kind === 'real-library' }
    : { all: () => true, 'known-libraries': r => r.split === 'known', 'development-controls': r => r.split === 'development', 'held-out-browser': r => r.split === 'holdout' };
  const cutsOut = Object.fromEntries(Object.entries(cuts).map(([cut, select]) => [cut, {
    before: metrics(old.rows.filter(select)), after: metrics(fresh.rows.filter(select)), ...(ablation ? { heapOnly: metrics(ablation.rows.filter(select)) } : {})
  }]));
  groups.push({ id, manifestSha256: old.manifestSha256, planSha256: old.planSha256, baseline: old.engine, engine: fresh.engine,
    browser: fresh.browser, node: fresh.node, memlabVersion: official.memlabVersion, memlabMs: summ(official.rows,r => r.ms),
    sameOrderedOutput: caseRows.filter(r => r.before.run === 'produced' && r.after.run === 'produced' && r.before.rankedIdSha256 === r.after.rankedIdSha256).length,
    ...(ablation ? { heapOnlyMatchesOld: caseRows.filter(r => r.before.run === 'produced' && r.heapOnly.run === 'produced' && r.before.rankedIdSha256 === r.heapOnly.rankedIdSha256).length } : {}),
    metrics: cutsOut, cases: caseRows });
}
for (const [set, reference] of [['quality-v1','quality-memlab'],['quality-repeat','repeat-memlab']]) {
  await compare('history-' + set, await get(current,'history-' + set + '-ab7fd17'), await get(current,'history-' + set + '-final'), await get(historical,reference));
}
for (const [name, prefix] of [['browser-primary','browser-eval'],['browser-repeat','browser-repeat']]) {
  await compare(name, await get(current,prefix + '-ab7fd17'), await get(current,prefix + '-final'), await get(current,prefix + '-memlab'),
    name === 'browser-primary' ? await get(current,prefix + '-ablation-final') : null);
}
const lines = ['# 浏览器监听器见证对照', '', '每次采集单独计分。历史每套 14 案，新采集每套 12 案。复采沿用同一方案与参数。历史表的 dev 与 holdout 沿用 R3 划分。C01 和 C03 在本轮均属于已知开发案例，H01 与 H02 才是本轮预留的浏览器对照。每个正例的分母是一个独立观察的挂载对象，未入榜计零分。负例前十按实际展示对象计审查量。', ''];
const ratio = (a,b) => a + '/' + b;
const arrow = (a,b) => a + ' → ' + b;
const rounded = n => n === null ? '—' : n.toFixed(3);
for (const g of groups) {
  lines.push('## ' + g.id, '', '冻结清单 `' + g.manifestSha256 + '`。', '',
    '| 集合 | 正例 | 候选内 | Hit@3 | Hit@10 | MRR | 最差并列 MRR | 负例 | 前三审查量 | 前十审查量 |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const [name, m] of Object.entries(g.metrics)) {
    const a = m.before, b = m.after;
    lines.push('| ' + [name, b.positives, arrow(a.selectedPositives,b.selectedPositives), arrow(a.hit3,b.hit3), arrow(a.hit10,b.hit10),
      arrow(rounded(a.mrr),rounded(b.mrr)), arrow(rounded(a.robustMrr),rounded(b.robustMrr)), b.negatives, arrow(a.review3,b.review3), arrow(a.review10,b.review10)].join(' | ') + ' |');
  }
  const x = g.metrics.all;
  lines.push('', '旧版／新版有效输出 ' + x.before.produced + '／' + x.after.produced + '，各计划 ' + x.after.scheduled + ' 案。逐案未知对象总计 ' +
    arrow(x.before.unknownRows,x.after.unknownRows) + '，已查对象 ' + x.after.inspected + '，合计预算 ' + x.after.instanceBudget + '。遗漏 ' +
    x.after.omittedGroups + ' 组，已选组内遗漏 ' + x.after.omittedInSelectedGroups + ' 个对象。未选组内对象数未枚举。异常判定 unknown ' +
    ratio(x.after.anomalyUnknown,x.after.produced) + '，负例明确报异常 ' + ratio(x.after.abnormalNegatives,x.after.negatives) + '。', '',
    '旧版／新版 CLI 耗时合计 ' + x.before.elapsedMs + '／' + x.after.elapsedMs + ' ms。官方 MemLab 聚类耗时 ' + g.memlabMs + ' ms。', '',
    '| 案例 | 划分 | 正例首次排名旧→新 | 新版并列区间 | ΔHit@3／@10 | 倒数排名差 | 负例前三／前十旧→新 | 检查数／64 | 遗漏组／组内对象 | 新版目标阶段 | MemLab 聚类／目标在代表路径 | 耗时旧／新 ms |',
    '|---|---|---:|---:|---:|---:|---|---:|---:|---|---|---:|');
  for (const r of g.cases) {
    const a = r.before, b = r.after, m = r.memlab;
    const rr = x => x.rank ? 1 / x.rank : 0;
    const fmt = row => row.run !== 'produced' ? row.run : row.rank ?? '未入榜';
    const hit = (row,k) => Number(Boolean(row.rank && row.rank <= k));
    const delta = a.positive && a.run === 'produced' && b.run === 'produced' ? ratio(hit(b,3)-hit(a,3),hit(b,10)-hit(a,10)) : '—';
    const tableRank = a.positive ? arrow(fmt(a),fmt(b)) : '—';
    lines.push('| ' + [r.id,b.split,tableRank,b.positive && b.interval ? b.interval.join('–') : '—',delta,b.positive ? rounded(rr(b)-rr(a)) : '—',
      b.positive ? '—' : arrow(ratio(a.irrelevantAt3,a.irrelevantAt10),ratio(b.irrelevantAt3,b.irrelevantAt10)),ratio(b.inspected,b.selectionBudget),
      ratio(b.omittedGroups,b.omittedInstances), b.reason ?? b.targetStage ?? b.run,
      m.run === 'produced' ? ratio(m.clusters,m.onTrace ? '是' : '否') : m.run,ratio(a.ms,b.ms)].join(' | ') + ' |');
  }
  if (g.heapOnlyMatchesOld !== undefined) lines.push('', '从清单移除登记信息后，' + ratio(g.heapOnlyMatchesOld,g.cases.length) + ' 案的入榜对象及次序与旧版完全相同。');
  lines.push('');
}
await mkdir(destination);
await writeFile(join(destination,'comparison.json'), JSON.stringify({groups},null,2) + '\n', { flag:'wx' });
await writeFile(join(destination,'comparison.md'), lines.join('\n').trimEnd() + '\n', { flag:'wx' });
