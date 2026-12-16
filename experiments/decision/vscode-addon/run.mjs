import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { hash } from '../../../src/config.mjs';
import { actions } from './actions.mjs';
import { bundle, session } from './web.mjs';
import { checkChain } from './evaluator/check-chain.mjs';

const bytes = file => readFileSync(new URL(file, import.meta.url));
const read = file => JSON.parse(bytes(file));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const manifest = read('manifest.json'), runtime = read('../../../windows/standard.json');
const original = read('../cases.json');
const cases = read('cases.json').cases;
const key = read('evaluator/key.json').cases;
const policy = original.browser;
const filter = process.argv[2] ?? 'all';
assert.equal(manifest.mode, 'Standard');
assert.equal(manifest.memsafe, false);
assert.equal(process.versions.node, runtime.node);
assert.equal(manifest.warmupCycles, 1);
assert.equal(policy.settle.gc, 2);
assert.deepEqual(original.cases.map(c => c.id), Array.from({ length: 8 }, (_, i) => 'P0' + (i + 1)));
assert.deepEqual(cases.map(c => c.id), ['VS01','VS02','VS03','VS-R01']);
assert.deepEqual(key.map(k => k.id), cases.map(c => c.id));
assert.ok(filter === 'all' || cases.some(c => c.id === filter));
const output = join(mkdtempSync('runs/vscode-addon-'), 'result.json');
const result = { started: new Date().toISOString(), head: git('rev-parse','HEAD'),
  runtime: { node: runtime.node, pnpm: runtime.pnpm, chrome: runtime.chrome, platform: process.platform },
  manifest, policy,
  digests: Object.fromEntries(['cases.json','manifest.json','host.ts','build.mjs','actions.mjs','web.mjs','run.mjs',
    'evaluator/check-chain.mjs', '../../../src/observation-meter.mjs','../../../src/ownership-observer.mjs',
    '../../../src/write-sites.mjs','../../../src/ownership-report.mjs',
    '../../../src/resource-observer.mjs','../../../src/runner.mjs'].map(name => [name, hash(bytes(name))])),
  cases: [] };
const save = () => writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
const errorText = e => String(e.stderr?.toString().trim() || e.message).slice(0, 800);

async function trial(id, app, side, probe, repeat, record) {
  const row = { id, side, probe, repeat, measure: id === 'VS02', actions: null, retained: null, released: null, sibling: null };
  record.trials.push(row);
  const start = performance.now();
  try {
    await session(app, row, runtime, manifest.budget.armMs, (page, cdp) => actions(page, cdp, row, policy));
    if (performance.now() - start > manifest.budget.armMs) throw Error('Session over budget');
    row.completed = true;
  } catch (e) {
    row.error = errorText(e);
    process.exitCode = 1;
  }
  row.ms = Math.round(performance.now() - start);
  console.log(id, side, probe ? 'on' : 'off', repeat, row.ms, row.error ?? [row.actions,row.retained,row.released,row.sibling]);
  save();
  return row;
}

async function runCase(record, k) {
  const { id } = record;
  if (id === 'VS-R01') {
    try {
      record.archive = git('rev-parse', '--verify', k.archive + '^{commit}');
      record.entry = git('ls-tree', record.archive, '--', k.entry);
      record.reason = 'Archived runner requires separate verification before execution';
    } catch { record.reason = '72e280b unavailable locally. Pinned versions and Node entry unavailable.'; }
    return;
  }
  const spec = manifest.builds.find(b => b.id === id);
  const repo = 'runs/' + spec.repo;
  assert.match(k.fixed, /^[a-f0-9]{40}$/);
  assert.equal(git('-C',repo,'rev-parse',k.fixed + '^1'), k.before);
  record.parentVerified = true;
  const apps = {};
  const sides = ['before','fixed'];
  for (const side of sides) {
    const start = performance.now();
    try {
      apps[side] = bundle(repo, k[side], spec.node);
      record.builds[side] = { sha: k[side], ...apps[side].data, ms: Math.round(performance.now() - start) };
      console.log(id, side, 'built', apps[side].data.node);
    } catch (e) {
      record.builds[side] = { sha: k[side], error: errorText(e) };
      process.exitCode = 1;
      console.log(id, side, record.builds[side].error);
    }
    save();
  }
  if (!apps.before || !apps.fixed) { record.reason = 'Environment or build blocked'; return; }
  assert.deepEqual(apps.before.data.locks, apps.fixed.data.locks);
  const off = [];
  const good = r => r.completed && r.actions && r.sibling && (r.side === 'before' ? r.retained : r.released);
  for (let i = 1; i <= policy.sessionsPerBuild; i++) {
    for (const side of sides) off.push(await trial(id, apps[side], side, false, i, record));
    if (!off.every(r => r.completed)) break;
  }
  if (off.length !== 2 * policy.sessionsPerBuild || !off.every(good)) {
    record.reason = 'Probe off: no complete stable positive and release pair';
    return;
  }
  const on = [];
  if (id === 'VS02') {
    record.instrumented = {};
    for (const side of sides) {
      const start = performance.now();
      apps[side] = bundle(repo, k[side], spec.node, true);
      const data = apps[side].data;
      assert.deepEqual(data.locks, record.builds[side].locks);
      assert.equal(data.tree, record.builds[side].tree);
      record.instrumented[side] = { sha: k[side], ...data, ms: Math.round(performance.now() - start) };
      console.log(id, side, 'instrumented', data.registry.size);
      save();
    }
  }
  for (const r of off) on.push(await trial(id, apps[r.side], r.side, true, r.repeat, record));
  if (on.some(r => !r.completed)) { record.reason = 'Probe-on incomplete'; return; }
  record.parity = on.every((r, i) => good(r) && JSON.stringify([r.handles,r.returns,r.facts,r.cycles,r.live,r.reopened]) ===
    JSON.stringify([off[i].handles,off[i].returns,off[i].facts,off[i].cycles,off[i].live,off[i].reopened]));
  record.eventCoverage = on.every(r => r.coverage?.completeWithinScope);
  if (id === 'VS02') {
    for (const r of on) r.review = checkChain(r, k.source);
    record.evidenceGate = record.parity && on.every(r => r.review.status === 'verified');
    if (!record.evidenceGate) {
      record.reason = 'Insufficient evidence or parity failure';
      process.exitCode = 1;
    } else record.reason = 'Known calibration only. Matched ownership evidence verified. Native event coverage is partial.';
    return;
  }
  if (!record.parity) record.reason = 'Probe parity failed';
  else if (!record.eventCoverage) record.reason = 'Behavior and identity only; incomplete observer event coverage';
}

console.log(output);
for (const c of cases.filter(c => filter === 'all' || filter === c.id)) {
  const record = { id: c.id, status: c.status, eligible: false, score: null, builds: {}, trials: [], parity: null };
  result.cases.push(record);
  try { await runCase(record, key.find(k => k.id === c.id)); }
  catch (e) { record.reason = errorText(e); process.exitCode = 1; }
  result.updated = new Date().toISOString();
  save();
  console.log(record.id, record.reason ?? 'paired calibration');
}
