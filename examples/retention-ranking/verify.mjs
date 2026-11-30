import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const flags = process.argv.slice(2);
if (flags.length && (flags.length !== 1 || flags[0] !== '--compare-baseline')) throw Error('Expected optional --compare-baseline');
const root = fileURLToPath(new URL('../../', import.meta.url));
const parent = resolve(root, 'runs');
await mkdir(parent, { recursive: true });
const dir = await mkdtemp(join(parent, 'retention-ranking-'));
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const baseline = 'f2903f0d341e1ce7d04d02b91c185fa7db39e7d5';

function run(args, allowed) {
  const proc = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 90000 });
  assert.ok(allowed.includes(proc.status), proc.error?.message ?? (proc.stdout + proc.stderr));
  return proc;
}

async function referenceCli() {
  const source = join(dir, 'baseline-cli');
  await mkdir(source);
  const archive = spawnSync('git', ['archive', '--format=tar', baseline, '--', 'src', 'package.json'],
    { cwd: root, windowsHide: true, maxBuffer: 8 * 1024 ** 2 });
  assert.equal(archive.status, 0, archive.error?.message ?? archive.stderr?.toString());
  const unpack = spawnSync('tar', ['-xf', '-', '-C', source], { input: archive.stdout, windowsHide: true });
  assert.equal(unpack.status, 0, unpack.error?.message ?? unpack.stderr?.toString());
  return join(source, 'src', 'cli.mjs');
}

async function analyze(series, rank = true, entry = 'src/cli.mjs') {
  const args = [entry, 'candidates', '--series', series, '--output', dir];
  if (rank) args.push('--rank-retention');
  const proc = run(args, [0, 2]), cli = JSON.parse(proc.stdout);
  const report = await json(cli.resultPath), markdown = await readFile(cli.markdownPath, 'utf8');
  if (rank) {
    const { anomalyAssessment, scope, ranked, unranked, leakVerdict } = report.retentionRanking;
    assert.equal(anomalyAssessment.status, 'unknown');
    assert.equal(anomalyAssessment.reason, 'no-independent-lifetime-evidence');
    assert.equal(leakVerdict, 'not-determined');
    assert.deepEqual(cli.retentionRanking.anomalyAssessment, anomalyAssessment);
    assert.deepEqual(cli.retentionRanking.scope, scope);
    assert.equal(scope.inspectedInstanceCount, ranked.length + unranked.length);
    assert.equal(scope.inspectedInstanceCount, report.selectedInstanceCount ?? 0);
    assert.equal(scope.omittedGroupCount, report.omittedGroupCount ?? null);
    assert.equal(scope.omittedInstanceCountInSelectedGroups, report.omittedInstanceCount ?? null);
    assert.equal(scope.instancesInOmittedGroups, 'not-enumerated');
    for (const group of report.groups ?? []) for (const instance of group.instances) {
      assert.deepEqual(instance.path.checkpoint, report.retentionRanking.pathCheckpoint);
    }
    assert.match(markdown, /异常判定 unknown/);
    assert.ok(markdown.includes('已检查 ' + scope.inspectedInstanceCount + ' 个对象'));
    assert.ok(markdown.includes('未选组 ' + (scope.omittedGroupCount ?? 'unknown')));
    assert.ok(markdown.includes('已选组内遗漏对象 ' + (scope.omittedInstanceCountInSelectedGroups ?? 'unknown')));
    assert.match(markdown, /未选组内对象数未枚举/);
  }
  return { cli, report, markdown, path: relative(dir, cli.resultPath), markdownPath: relative(dir, cli.markdownPath), exitCode: proc.status };
}

// Run directories, wall time and RSS differ across independent workers.
function stableCommand({ output, resultPath, markdownPath, logPath, elapsedMs, resources, ...fields }) { return fields; }
function candidateData(report) {
  const { resources, retentionRanking, ...fields } = structuredClone(report);
  if (retentionRanking) for (const group of fields.groups) for (const instance of group.instances) {
    delete instance.path.checkpoint; // Independently checked above for every opt-in path.
  }
  return fields;
}

const summary = { node: process.version, cases: {} };
const growing = [0, 1, 2, 3, 4, 5, 5];
for (const mode of ['retained', 'filling-cache', 'fixed', 'cache', 'moved-holder']) {
  const folder = join(dir, mode), seriesPath = join(folder, 'series.json');
  run(['examples/retention-ranking/capture.mjs', mode, folder], [0]);
  const { report, markdown, path, markdownPath, exitCode } = await analyze(seriesPath);
  const ranking = report.retentionRanking, oracle = await json(join(folder, 'oracle.json'));
  const series = await json(seriesPath);
  assert.deepEqual(ranking.checkpoints, series.points.map(({ phase, cycle }) => ({ phase, cycle })));
  assert.deepEqual(ranking.pathCheckpoint, { phase: 'back', cycle: 5 });
  assert.match(markdown, /候选路径取自 back-5/);
  const panelCounts = oracle.occupancy.map(row => row.panels);
  const cacheCounts = oracle.occupancy.map(row => row.cache);
  const target = ranking.ranked.find(row => row.nodeId === oracle.firstPanel);
  const moved = ranking.unranked.find(row => row.nodeId === oracle.firstPanel);

  if (mode === 'retained' || mode === 'filling-cache') {
    assert.deepEqual(panelCounts, growing);
    assert.equal(target?.rank, 1);
    assert.equal(target.holderId, oracle.panelHolderId);
    assert.equal(target.consecutiveCloses, 5);
    assert.deepEqual(target.observedPath.checkpoint, ranking.pathCheckpoint);
    assert.deepEqual(target.observations, [false, true, true, true, true, true, true]);
    assert.deepEqual(target.occupancy, panelCounts);
    assert.equal(ranking.ranked.length, 4);
    assert.ok(report.selectedInstanceCount > 10);
    assert.equal(oracle.panelCapacity, mode === 'retained' ? null : 10);
    assert.equal(oracle.panelEvictions, 0);
    if (mode === 'filling-cache') assert.deepEqual(oracle.afterWindow, { additionalInserts: 6, count: 10, evictions: 1 });
  } else if (mode === 'moved-holder') {
    assert.deepEqual(panelCounts, [0, 1, 2, 3, 4, 5, 4]);
    assert.equal(target, undefined);
    assert.equal(moved?.reason, 'followup-path-not-observed');
    assert.equal(moved.holderId, oracle.panelHolderId);
    assert.notEqual(moved.holderId, oracle.followupHolderId);
    const instance = report.groups.flatMap(group => group.instances).find(row => row.nodeId === oracle.firstPanel);
    assert.equal(instance.followup, 'present');
    assert.deepEqual(instance.path.checkpoint, { phase: 'back', cycle: 5 });
    assert.deepEqual(moved.observations, [false, true, true, true, true, true, false]);
    assert.deepEqual(moved.occupancy, panelCounts);
    assert.deepEqual(moved.observedPath.checkpoint, ranking.pathCheckpoint);
    assert.match(markdown, /followup-5 未观察到原路径的对象/);
    assert.ok(markdown.includes('对象 #' + moved.nodeId + '，#' + moved.holderId + ' 是 back-5 观察到的直接持有者'));
  } else {
    assert.deepEqual(panelCounts, [0, 0, 0, 0, 0, 0, 0]);
    assert.equal(ranking.ranked.length, 0);
  }

  if (mode !== 'fixed') {
    assert.deepEqual(cacheCounts, [0, 1, 2, 2, 2, 2, 2]);
    assert.equal(oracle.evictions, 3);
    assert.equal(oracle.cacheIds.length, oracle.capacity);
    assert.ok(oracle.cacheIds.every(id => !ranking.ranked.some(row => row.nodeId === id)));
    const cacheMember = ranking.unranked.find(row => row.nodeId === oracle.cacheIds[0]);
    assert.equal(cacheMember?.reason, 'holder-growth-not-sustained');
    assert.deepEqual(cacheMember.occupancy, cacheCounts);
  }
  summary.cases[mode] = { report: path, markdown: markdownPath, exitCode, status: ranking.status,
    anomaly: ranking.anomalyAssessment.status, scope: ranking.scope, ranked: ranking.ranked.length,
    targetId: oracle.firstPanel, targetRank: target?.rank ?? null, panelCounts, panelCapacity: oracle.panelCapacity,
    panelEvictions: oracle.panelEvictions, cacheCapacity: oracle.capacity, cacheCounts, evictions: oracle.evictions,
    ...(oracle.afterWindow ? { afterWindow: oracle.afterWindow } : {}),
    ...(moved ? { targetReason: moved.reason, targetObservations: moved.observations, pathCheckpoint: moved.observedPath.checkpoint,
      backHolderId: moved.holderId, oracleFollowupHolderId: oracle.followupHolderId } : {}) };
  if (mode !== 'retained') continue;

  const ordinary = await analyze(seriesPath, false);
  assert.ok(!Object.hasOwn(ordinary.report, 'retentionRanking'));
  assert.ok(!Object.hasOwn(ordinary.cli, 'retentionRanking'));
  assert.doesNotMatch(ordinary.markdown, /持续保留线索排序/);
  assert.deepEqual(candidateData(ordinary.report), candidateData(report));
  summary.cases.default = { report: ordinary.path, markdown: ordinary.markdownPath, exitCode: ordinary.exitCode, identicalCandidateData: true };
  if (flags.includes('--compare-baseline')) {
    const reference = await analyze(seriesPath, false, await referenceCli());
    assert.deepEqual(candidateData(ordinary.report), candidateData(reference.report));
    assert.deepEqual(stableCommand(ordinary.cli), stableCommand(reference.cli));
    assert.equal(ordinary.exitCode, reference.exitCode);
    assert.equal(ordinary.markdown, reference.markdown);
    Object.assign(summary.cases.default, { reference: baseline, referenceReport: reference.path,
      identicalDefaultJsonExceptResources: true, identicalDefaultMarkdown: true, identicalStableCliFields: true });
  }

  const smallManifest = join(folder, 'limited-selection.json');
  await writeFile(smallManifest, JSON.stringify({ ...series, selection: { maxGroups: 2, maxInstancesPerGroup: 1, maxInstances: 1 } }));
  const limited = await analyze(smallManifest), scope = limited.report.retentionRanking.scope;
  assert.equal(scope.inspectedInstanceCount, 1);
  assert.ok(scope.omittedGroupCount > 0 && scope.omittedInstanceCountInSelectedGroups > 0);
  summary.cases['limited-selection'] = { report: limited.path, markdown: limited.markdownPath, scope, exitCode: limited.exitCode };

  for (const [label, change, reason] of [
    ['no-identity', { identity: undefined }, 'same-isolate-not-established'],
    ['mixed-epochs', { points: series.points.map((p, i) => i === 2 ? { ...p, epochId: 'another-session' } : p) }, 'inconsistent-capture-epoch'],
    ['no-strong-path', { rootIds: [oracle.emptyRoot] }, 'no-supported-strong-path'],
  ]) {
    const manifest = join(folder, label + '.json');
    await writeFile(manifest, JSON.stringify({ ...series, ...change }, null, 2));
    const check = await analyze(manifest), result = check.report.retentionRanking;
    assert.equal(result.status, 'unknown');
    assert.equal(result.ranked.length, 0);
    const observedReason = result.reason ?? result.unranked.find(row => row.nodeId === oracle.firstPanel)?.reason;
    assert.equal(observedReason, reason);
    summary.cases[label] = { report: check.path, markdown: check.markdownPath, exitCode: check.exitCode,
      status: result.status, anomaly: result.anomalyAssessment.status, ranked: 0, reason };
  }
}
const summaryPath = join(dir, 'acceptance.json');
await writeFile(summaryPath, JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
console.log(summaryPath);
