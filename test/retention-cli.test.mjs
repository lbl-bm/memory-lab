import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture } from './helpers/incoming-oracle.mjs';

test('CLI ranking is opt-in, rechecks repeated edges and abstains without a capture epoch', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'retention-cli-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const points = [];
  for (const [i, phase] of ['baseline', 'back', 'back', 'back', 'followup'].entries()) {
    const cycle = Math.min(i, 3);
    const items = Array.from({length: cycle}, (_, j) => ({id: j + 2, name: 'Item'}));
    const heap = fixture([{id: 1, name: 'Queue'}, ...items],
      items.map(({id}, j) => ({from: 1, to: id, type: 'element', name: j})));
    const path = join(dir, i + '.heapsnapshot');
    await writeFile(path, JSON.stringify(heap));
    points.push({path, phase, cycle});
  }
  const identity = {kind: 'same-isolate', asserted: true, statement: 'One fixture with stable IDs.'};
  const series = join(dir, 'series.json');
  const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));
  async function run(code, ...flags) {
    await writeFile(series, JSON.stringify({schemaVersion: '0.1.0', identity, rootIds: [1], points}));
    const result = spawnSync(process.execPath, [cli, 'candidates', '--series', series, '--output', dir, ...flags],
      { encoding: 'utf8', timeout: 20000, windowsHide: true });
    assert.equal(result.status, code, result.stdout + result.stderr);
    const summary = JSON.parse(result.stdout);
    return {summary, report: JSON.parse(await readFile(summary.resultPath))};
  }
  const rejected = await run(2, '--rank-retention');
  assert.equal(rejected.summary.retentionRanking.status, 'unknown');
  assert.equal(rejected.report.retentionRanking.reason, 'capture-epoch-not-established');

  identity.epochId = 'sample';
  const plain = await run(0);
  assert.ok(!('retentionRanking' in plain.summary) && !('retentionRanking' in plain.report));
  const ranked = await run(0, '--rank-retention');
  assert.equal(ranked.summary.retentionRanking.rankedCount, 2);
  assert.equal(ranked.report.retentionRanking.anomalyAssessment.status, 'unknown');
  assert.deepEqual(ranked.report.retentionRanking.ranked.map(r => r.nodeId), [2, 3]);
  assert.deepEqual(ranked.report.retentionRanking.ranked[0].occupancy, [0, 1, 2, 3, 3]);
  assert.deepEqual(ranked.report.completeness, plain.report.completeness);
  assert.match(await readFile(ranked.summary.markdownPath, 'utf8'), /持续保留线索排序/);
});
