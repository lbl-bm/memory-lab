import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture } from './helpers/incoming-oracle.mjs';
import { validateCandidateSeries } from '../src/candidates.mjs';

const script = file => fileURLToPath(new URL('../experiments/triplet/' + file, import.meta.url));
test('stored triplet outputs, provider prediction seals and representative chains are mutually consistent', () => {
  const run = spawnSync(process.execPath, [script('verify.mjs')], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /118 documents, 10 triplets and 12 custom-filter runs/);
});

test('triplet screen excludes existing, target-only and final-only IDs without weakening the old entry point', t => {
  const dir = mkdtempSync(join(tmpdir(), 'memory-lab-triplet-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const points = ['baseline', 'target', 'followup'].map((phase, i) => {
    const ids = [[2], [2, 3, 4], [2, 3, 5]][i];
    const data = fixture([{ id: 1, name: 'root', type: 'synthetic' }, ...ids.map(id => ({ id, name: 'Object' }))],
      ids.map(id => ({ from: 1, to: id, type: 'property', name: String(id) })));
    const path = phase + '.heapsnapshot';
    writeFileSync(join(dir, path), JSON.stringify(data));
    return { phase, cycle: i ? 3 : 0, path };
  });
  const series = { schemaVersion: '0.1.0', identity: { kind: 'same-isolate', epochId: 'test', asserted: true,
    statement: 'Logical IDs' }, rootIds: [1], points };
  assert.throws(() => validateCandidateSeries(series), /at least 3 completed back snapshots/);
  const path = join(dir, 'series.json'), dest = join(dir, 'result.json');
  writeFileSync(path, JSON.stringify(series));
  const call = () => spawnSync(process.execPath, [script('screen.mjs'), path, dest], { encoding: 'utf8' });
  const run = call();
  assert.equal(run.status, 0, run.stderr);
  const result = JSON.parse(readFileSync(dest));
  assert.equal(result.survivorCount, 1);
  assert.deepEqual(result.groups[0].instances.map(r => r.nodeId), [3]);
  series.points[1].path = series.points[2].path;
  writeFileSync(path, JSON.stringify(series));
  assert.match(call().stderr, /2 !== 3/);
});
