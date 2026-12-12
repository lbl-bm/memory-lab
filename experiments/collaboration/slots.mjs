import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildIncomingIndex } from '../../src/incoming-index.mjs';
import { searchReversePaths } from '../../src/reverse-paths.mjs';
import { sha256 } from '../../src/heap-identity.mjs';
import { cli, size, json, here, save, parent } from './harness.mjs';

const dir = mkdtempSync(join(parent, 'extension-slot-'));
console.log(dir);
function traceToElement(folder, row) {
  if (!row.extension || !row.element) return null;
  const index = buildIncomingIndex(json(join(folder, 'followup-3.heapsnapshot')));
  const result = searchReversePaths(index, row.elementId, { rootIds: [row.id], edgePolicy: 'exclude-weak' });
  return { outcome: result.outcome, edges: result.path?.edges.map(e => [e.source.id, e.type, e.nameOrIndex, e.target.id]) };
}
function run(arm) {
  const folder = join(dir, arm);
  mkdirSync(folder);
  for (const opts of [[], ['--without-probe']]) {
    execFileSync(process.execPath, ['--expose-gc', '--enable-source-maps', join(here, 'slot-capture.mjs'), arm, folder, ...opts],
      { cwd: here, env: { TZ: 'UTC' }, timeout: 90000, stdio: 'inherit' });
  }
  const common = ['candidates', '--series', join(folder, 'series.json'), '--output', folder];
  const baseline = cli(...common);
  const memlab = cli('analyze', '--run', folder, '--final-phase', 'followup');
  const experiment = cli(...common, '--ownership', join(folder, 'owners.json'));
  const base = json(baseline.data.resultPath), report = json(experiment.data.resultPath);
  const snapshots = json(join(folder, 'series.json')).points.map(p => sha256(readFileSync(join(folder, p.path))));
  assert.deepEqual(snapshots, json(join(folder, 'owners.json')).checkpoints.map(p => p.sha256));
  assert.equal(memlab.data.inputsMatchAfterAnalysis, true);
  assert.equal(memlab.data.inputSnapshots[0].sha256, snapshots[0]);
  assert.equal(memlab.data.inputSnapshots[2].sha256, snapshots.at(-1));
  assert.deepEqual(report.groups, base.groups);
  const oracle = json(join(folder, 'oracle.json')), bare = json(join(folder, 'without-probe.json'));
  const behavior = data => JSON.parse(JSON.stringify(data, (key, value) =>
    ['id', 'elementId', 'captureMs'].includes(key) ? undefined : value));
  assert.deepEqual(behavior(oracle), behavior(bare));
  const last = oracle.followup.at(-1);
  const all = base.groups.flatMap(g => g.instances);
  const metrics = run => ({ wallMs: run.wallMs, status: run.data.status, exit: run.exit, stdoutBytes: run.stdoutBytes,
    full: size(run.data.resultPath ?? run.data.candidateFile) });
  const result = {
    arm, node: process.version, snapshots, oracle, noProbeMatched: true, extensionToElement: traceToElement(folder, last),
    baseline: { ...metrics(baseline), totalFamilies: base.candidateGroupCount, displayed: base.groups.length,
      sampledLast: all.some(row => row.nodeId === last.id), pathContainsLast: all.some(row =>
        (row.path?.path ?? row.path?.witnessPath)?.nodes.some(node => node.id === last.id)), markdown: size(baseline.data.markdownPath) },
    memlab: { ...metrics(memlab), input: memlab.data.inputSnapshots, version: memlab.data.engine.version,
      candidates: memlab.data.candidateCount },
    ownership: { ...metrics(experiment), first: size(experiment.data.firstEvidencePath), assessment: report.ownership,
      matchesLatest: !!last.id && report.ownership.firstEvidence?.receiverId === last.id,
      livePeerFlagged: report.ownership.findings.some(f => f.rows.some(r => r.scope === 'persistent')) }
  };
  save(join(folder, 'summary.json'), result);
  console.log(JSON.stringify({ arm, first: report.ownership.firstEvidence, outcome: last, memlab: result.memlab.candidates }));
  return result;
}
const combined = { case: 'tiptap-singleton-replacement', calibration: true, encoding: 'o200k_base',
  agentCalls: null, before: run('before'), fixed: run('fixed') };
save(join(dir, 'results.json'), combined);
