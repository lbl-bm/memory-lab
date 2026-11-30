import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [outArg, split, dataArg = 'runs', verifyMode = 'locked'] = process.argv.slice(2);
if (!outArg || !['frozen', 'holdout'].includes(split) || !['locked', 'recapture'].includes(verifyMode)) {
  throw Error('Usage: node evaluate.mjs NEW_OUTPUT frozen|holdout [FRESH_DATA_PARENT] [locked|recapture]');
}
const out = resolve(outArg);
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n', {flag: 'wx'});
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const canon = bytes => hash(bytes.toString('utf8').replaceAll('\r\n', '\n'));
const planFile = new URL('plan.json', import.meta.url);
const plan = await json(planFile);
const version = {old: plan.old, experiment: '3b4de52cefccc8237d002ef0b60294213a27dfef'};
const historic = await json(new URL('../registration-review/results.json', import.meta.url));
const oldSets = [
  ['quality-v1', 'quality-repeat', 'memory-lab-retention-quality/runs', 'ranking-quality'],
  ['browser-witness', 'browser-repeat', 'memory-lab-browser-retention-witness/runs', 'browser-witness'],
  ['review-primary', 'review-repeat', 'memory-lab-registration-review/runs/isolated-action', 'registration-review'],
];
const datasets = [];
if (split === 'holdout') {
  for (const name of ['dispatch-primary', 'dispatch-repeat']) datasets.push({name, folder: resolve(root, dataArg, name), specs: plan});
} else {
  for (const [first, second, base, source] of oldSets) {
    const specs = await json(new URL('../' + source + '/plan.json', import.meta.url));
    for (const name of [first, second]) datasets.push({name, folder: resolve(root, '..', base, name), specs});
  }
}
await mkdir(out);
async function archive(which, commit) {
  const engine = join(out, which);
  await mkdir(engine);
  const packed = spawnSync('git', ['archive', '--format=tar', commit, '--', 'src', 'package.json'], {cwd: root, maxBuffer: 8*1024**2, windowsHide: true});
  assert.equal(packed.status, 0, String(packed.stderr));
  const unpack = spawnSync('tar', ['-xf', '-', '-C', engine], {input: packed.stdout, windowsHide: true});
  assert.equal(unpack.status, 0, String(unpack.stderr));
  return join(engine, 'src', 'cli.mjs');
}
const cli = {};
for (const [key, commit] of Object.entries(version)) cli[key] = await archive(key, commit);
async function verify(folder, files) {
  for (const [file, digest] of Object.entries(files)) assert.equal(hash(await readFile(join(folder, file))), digest, file);
}
async function invoke(which, series, dest) {
  const argv = [cli[which], 'candidates', '--rank-retention', '--series', series, '--output', dest];
  if (which === 'experiment') argv.push('--dispatch-witness');
  const start = performance.now();
  const proc = spawnSync(process.execPath, argv, {encoding: 'utf8', timeout: 120000, maxBuffer: 8*1024**2, windowsHide: true});
  const run = {status: 'produced', exit: proc.status, ms: Math.round(performance.now()-start)};
  await save(join(dest, '..', which + '-invocation.json'), {argv, executable: process.execPath, ...run});
  if (![0,2].includes(proc.status)) return {run: {...run, status: 'cli-failed', error: proc.error?.message ?? proc.stderr}};
  try {
    const envelope = JSON.parse(proc.stdout);
    const report = await json(envelope.resultPath);
    if (!report.retentionRanking) throw Error('No ranking in output');
    return {run, report};
  } catch (e) { return {run: {...run, status: 'no-usable-output', error: e.message}}; }
}
function tie(a) {
  const tier = a.growthBasis === 'verified-dispatch-cohort' ? 2 : a.growthBasis === 'registered-listener-cohort' ? 1 : 0;
  return [tier, a.consecutiveCloses, a.recentGrowth, a.growthBasis === 'direct-holder'].join('/');
}
function score(report, labels, presence) {
  const r = report.retentionRanking;
  const selected = [...r.ranked, ...r.unranked];
  const order = r.ranked.map(x => x.nodeId);
  const indices = r.checkpoints.map(p => p.phase);
  const lastBack = indices.lastIndexOf('back'), follow = indices.indexOf('followup');
  const dispatch = r.listenerWitness?.dispatchCoverage;
  const targets = labels.map((id,i) => {
    const row = selected.find(v => v.nodeId === id);
    const observations = row?.observations ?? [];
    const app = dispatch?.rows.find(v => v.nodeId === id)?.observations ?? [];
    const peers = row?.rank ? r.ranked.filter(a => tie(a) === tie(row)) : [];
    return {id, present: presence[i], selected: Boolean(row), rank: row?.rank ?? null,
      tie: peers.length ? [peers[0].rank, peers.at(-1).rank] : null,
      state: row?.rank ? 'ranked' : !presence[i] ? 'absent-at-final' : row ? 'selected-unranked' : 'not-selected',
      reason: row?.reason ?? row?.status ?? null, basis: row?.growthBasis ?? null,
      dispatchScore: row?.observedPath?.dispatch ? {registration:row.observedPath.registration,recordId:row.observedPath.dispatch.recordId,
        applicationHandlerId:row.observedPath.dispatch.applicationHandlerId, observations:row.observations, cohort:row.growthOccupancy,
        consecutiveCloses:row.consecutiveCloses, recentGrowth:row.recentGrowth??null} : null,
      finalBack: Boolean(observations[lastBack] || app[lastBack]), followup: Boolean(observations[follow] || app[follow]),
      dispatchBack: Boolean(app[lastBack]), dispatchFollowup: Boolean(app[follow])};
  });
  return {reportStatus: report.status, rankingStatus: r.status, anomaly: r.anomalyAssessment.status,
    scope: r.scope, unknownRows: r.unranked.filter(x => x.status === 'unknown').length, ranked: order.length,
    negativeReview3: Math.min(3, order.length), negativeReview10: Math.min(10, order.length), orderedHash: hash(JSON.stringify(order)),
    targets, dispatchBackObjects:dispatch?.rows.filter(v=>v.observations[lastBack]).length??0,
    dispatchFollowupObjects:dispatch?.rows.filter(v=>v.observations[follow]).length??0, truncatedCheckpoints: dispatch?.truncatedCheckpoints ?? [], order,
    sampled: selected.map(x=>x.nodeId).sort((a,b)=>a-b)};
}
const sets = [];
for (const {name, folder, specs} of datasets) {
  const frozen = await readFile(join(folder, 'freeze.json'));
  const manifest = JSON.parse(frozen), digest = hash(frozen);
  const oldSet = historic.sets.find(s => s.name === name);
  if (oldSet) { assert.equal(plan.frozen[name], digest); assert.equal(oldSet.manifestSha256,digest); }
  else {
    const planBytes = await readFile(planFile);
    assert.ok([canon(planBytes),hash(planBytes)].includes(manifest.planSha256));
    if (verifyMode === 'locked') {
      const locked = await readFile(new URL(name.endsWith('primary') ? 'frozen-primary.json' : 'frozen-repeat.json', import.meta.url));
      assert.ok([hash(locked), canon(locked)].includes(digest));
    }
  }
  const set = {name, manifestSha256: digest, browser: manifest.browser, node:process.version, rows:[]};
  sets.push(set);
  await mkdir(join(out, name));
  for (const spec of specs.cases) {
    const f = manifest.cases.find(c => c.id === spec.id), dir = join(folder, spec.id), dest = join(out, name, spec.id);
    const row = {id: spec.id, kind:spec.kind, originalSplit:spec.split,
      r6Use: split==='holdout'?'new holdout':name.startsWith('review-') && ['J01','J02'].includes(spec.id)?'R6 development':'frozen historical control',
      snapshotFiles: Object.keys(f?.files??{}).filter(v=>v.endsWith('.heapsnapshot')).length, frozenFiles:Object.keys(f?.files??{}).length};
    set.rows.push(row);
    if (f?.status !== 'frozen') {row.status=f?.status ?? 'missing-capture'; continue;}
    await verify(dir, f.files);
    await mkdir(dest);
    const outputs = {};
    for (const which of Object.keys(cli)) {
      const returned = await invoke(which, join(dir, 'series.json'), join(dest, which));
      row[which] = returned.run; outputs[which] = returned.report;
    }
    await verify(dir, f.files);
    // Only the scorer reads independent application labels and response probes.
    const oracle=await json(join(dir, 'oracle.json'));
    const labels=oracle.labels ?? [oracle.labelId], presence=oracle.presence ?? [oracle.present];
    row.positive=spec.positiveLabels ?? labels.map(() => spec.positive);
    if (spec.positiveLabels) {
      assert.deepEqual(row.positive,oracle.positiveLabels);
      assert.deepEqual(spec.presence,presence);
      row.response=await json(join(dir,'response.json'));
    }
    for (const which of Object.keys(cli)) if (outputs[which]) Object.assign(row[which],score(outputs[which],labels,presence));
    const a=row.old, b=row.experiment;
    row.status=a.status==='produced' && b.status==='produced' ? 'paired' : 'unpaired';
    if (row.status==='paired') {
      row.prefixPreserved=JSON.stringify(a.order)===JSON.stringify(b.order.slice(0,a.order.length));
      row.sameSelection=JSON.stringify(a.sampled)===JSON.stringify(b.sampled);
      if (oldSet) assert.equal(a.orderedHash,oldSet.rows.find(c=>c.id===spec.id).orderedHash,'Archived R4 ranks changed');
    }
    for (const entry of [a,b]) {delete entry.order;delete entry.sampled;}
    console.log(name, spec.id, row.status, b.targets?.map(t=>t.rank ?? '-').join(',') ?? '');
  }
  await save(join(out, name, 'scores.json'), set);
}
await save(join(out, 'results.json'), {version, split, verifyMode, sets});
