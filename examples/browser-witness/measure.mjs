import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [input, kind, engine, output, mode = 'inventory'] = process.argv.slice(2);
const split = 'all';
if (!input || !['historical', 'browser'].includes(kind) || !['inventory','heap-only'].includes(mode) || !engine || !output) {
  throw Error('Usage: node measure.mjs DATASET historical|browser COMMIT|memlab NEW_OUTPUT [inventory|heap-only]');
}
const root = fileURLToPath(new URL('../../', import.meta.url)), data = resolve(input), out = resolve(output);
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const manifestBytes = await readFile(join(data, 'freeze.json')), freeze = JSON.parse(manifestBytes);
const protocol = JSON.parse(await readFile(new URL('./plan.json', import.meta.url)));
const planBytes = await readFile(new URL(kind === 'historical' ? '../ranking-quality/plan.json' : './plan.json', import.meta.url)), plan = JSON.parse(planBytes);
if (![digest(planBytes), digest(planBytes.toString('utf8').replaceAll('\r\n', '\n'))].includes(freeze.planSha256)) throw Error('Plan changed since capture');
if (kind === 'historical' && !Object.values(protocol.historical).includes(digest(manifestBytes))) throw Error('Unknown historical byte manifest');
await mkdir(out);
const require = createRequire(import.meta.url);
let commit = null, cli;
if (engine !== 'memlab') {
  if (!/^[a-f0-9]{7,40}$/i.test(engine)) throw Error('Specify an immutable local commit');
  const revision = spawnSync('git', ['rev-parse', '--verify', engine + '^{commit}'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (revision.status !== 0) throw Error(revision.stderr);
  commit = revision.stdout.trim();
  const copy = join(out, 'engine');
  await mkdir(copy);
  const archive = spawnSync('git', ['archive', '--format=tar', commit, '--', 'src', 'package.json'], { cwd: root, windowsHide: true, maxBuffer: 8 * 1024 ** 2 });
  if (archive.status !== 0) throw Error(archive.stderr.toString());
  const unpack = spawnSync('tar', ['-xf', '-', '-C', copy], { input: archive.stdout, windowsHide: true });
  if (unpack.status !== 0) throw Error(unpack.stderr.toString());
  cli = join(copy, 'src', 'cli.mjs');
}
const results = { engine: commit ?? 'memlab', memlabVersion: require('memlab/package.json').version, kind, mode, node: process.version,
  browser: freeze.browser, manifestSha256: digest(manifestBytes), planSha256: freeze.planSha256, rows: [] };
async function checkFiles(folder, files) {
  for (const [name, hash] of Object.entries(files)) {
    if (digest(await readFile(join(folder, name))) !== hash) throw Error('Frozen input changed: ' + join(folder, name));
  }
}
function tracesOf(clusters) {
  return clusters.map(cluster => Object.keys(cluster).filter(key => /^\d+:/.test(key))
    .sort((a, b) => parseInt(a) - parseInt(b))
    .map(key => Number(/\]\([^)]+\)\s+@(\d+)\b/.exec(key)?.[1]) || null));
}
for (const spec of plan.cases.filter(item => split === 'all' || item.split === split)) {
  const frozen = freeze.cases.find(item => item.id === spec.id), folder = join(data, spec.id), dest = join(out, spec.id);
  const row = { id: spec.id, positive: spec.positive, split: spec.split, kind: spec.kind };
  results.rows.push(row);
  if (frozen?.status !== 'frozen') { row.run = frozen?.status ?? 'no-capture'; continue; }
  await checkFiles(folder, frozen.files);
  await mkdir(dest);
  const argv = engine === 'memlab'
    ? ['--expose-gc', '--max-old-space-size=2048', join(root, 'src', 'memlab-worker.mjs'), ...frozen.triple.map(name => join(folder, name)), dest]
    : [cli, 'candidates', '--rank-retention', '--series', join(folder, mode === 'heap-only' ? 'heap-only.json' : 'series.json'), '--output', dest];
  const start = performance.now();
  const proc = spawnSync(process.execPath, argv, { cwd: root, windowsHide: true, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 ** 2 });
  row.ms = Math.round(performance.now() - start);
  row.exit = proc.status;
  await save(join(dest, 'invocation.json'), { executable: process.execPath, argv, exit: proc.status, ms: row.ms, error: proc.error?.message });
  await writeFile(join(dest, 'process.log'), (proc.stdout ?? '') + (proc.stderr ?? ''), { flag: 'wx' });
  if (proc.error || !(engine === 'memlab' ? [0] : [0, 2]).includes(proc.status)) {
    row.run = proc.error ? 'could-not-complete' : 'process-failed'; continue;
  }
  // Ground truth is opened only in the scorer, after the analyzer exited.
  const { labelId, present } = await read(join(folder, 'oracle.json'));
  row.labelId = labelId; row.labelSurvived = present;
  try {
    if (engine === 'memlab') {
      const clusters = await read(join(dest, 'candidates.json'));
      if (!Array.isArray(clusters)) throw Error('Unexpected cluster output');
      row.run = 'produced'; row.clusters = clusters.length;
      const traces = tracesOf(clusters);
      row.decodedRepresentatives = traces.filter(trace => trace.length && trace.at(-1) !== null).length;
      row.endpoint = traces.some(trace => trace.at(-1) === labelId) ? 'present'
        : row.decodedRepresentatives === clusters.length ? 'absent-from-output' : 'unreadable-output';
      row.onTrace = traces.some(trace => trace.includes(labelId));
    } else {
      const envelope = JSON.parse(proc.stdout), report = await read(envelope.resultPath);
      const rank = report.retentionRanking, allRows = [...rank.ranked, ...rank.unranked];
      const match = allRows.find(item => item.nodeId === labelId), best = rank.ranked.find(item => item.nodeId === labelId);
      const classOf = item => JSON.stringify([item.growthBasis === 'registered-listener-cohort', item.consecutiveCloses, item.recentGrowth, item.growthBasis === 'direct-holder']);
      const ties = best ? rank.ranked.filter(item => classOf(item) === classOf(best)).map(item => item.rank) : [];
      row.interval = ties.length ? [Math.min(...ties), Math.max(...ties)] : null;
      row.rankedIdSha256 = digest(JSON.stringify(rank.ranked.map(x => x.nodeId)));
      row.registration = rank.listenerWitness?.status ?? 'no-inventory-analysis';
      row.registrationReason = rank.listenerWitness?.reason ?? null;
      row.witness = match?.growthBasis === 'registered-listener-cohort' ? { registration: match.observedPath.registration, suffix: match.observedPath.edges,
        checkpoint: match.observedPath.checkpoint, observations: match.observations, occupancy: match.growthOccupancy } : null;
      row.additionalWitnessCount = rank.ranked.filter(item => item.growthBasis === 'registered-listener-cohort').length;
      row.selectionBudget = plan.selection.maxInstances;
      Object.assign(row, { run: 'produced', reportStatus: report.status, rankStatus: rank.status, anomaly: rank.anomalyAssessment.status,
        inspected: rank.scope.inspectedInstanceCount, selectedGroups: rank.scope.selectedGroupCount,
        omittedGroups: rank.scope.omittedGroupCount, omittedInstances: rank.scope.omittedInstanceCountInSelectedGroups,
        unknownRows: rank.unranked.filter(item => item.status === 'unknown').length, ranked: rank.ranked.length,
        rank: spec.positive ? best?.rank ?? null : null,
        targetStage: !present ? 'absent-at-final' : best ? 'ranked' : match ? 'selected-unranked' : 'not-selected',
        reason: match?.reason ?? null, irrelevantAt3: spec.positive ? null : Math.min(3, rank.ranked.length),
        irrelevantAt10: spec.positive ? null : Math.min(10, rank.ranked.length) });
    }
  } catch (error) { row.run = 'no-usable-output'; row.error = error.message; }
  await checkFiles(folder, frozen.files);
  console.log(row.id, row.run, row.targetStage ?? row.endpoint, row.rank ?? '-', row.ms + ' ms');
}
await save(join(out, 'results.json'), results);
