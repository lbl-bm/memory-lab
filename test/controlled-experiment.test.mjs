import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha256 } from '../src/heap-identity.mjs';
import { assertPaired, score, validateManifest, verifyCapture } from '../src/experiment/protocol.mjs';

const manifest = JSON.parse(await readFile(new URL('../examples/controlled-node.json', import.meta.url)));

test('the experiment fixes the schedule, one varying factor and evidence mode', () => {
  validateManifest(manifest);
  for (const change of [
    { schemaVersion: '2' }, { gc: 0 }, { settleMs: -1 }, { evidence: 'shared' },
    { phases: ['baseline', 'target', 'final'] }, { variants: ['retain'] }, { override: true }
  ]) assert.throws(() => validateManifest({ ...manifest, ...change }));
});

test('capture check rejects missing, swapped, repeated or modified heap data', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'controlled-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const artifacts = [];
  for (const phase of manifest.phases) {
    const path = phase + '.heapsnapshot';
    await writeFile(join(dir, path), phase);
    artifacts.push({ phase, path, kind: 'heap-snapshot', bytes: phase.length, sha256: sha256(phase) });
  }
  const { hashes } = await verifyCapture(dir, artifacts);
  assert.deepEqual(hashes.map(h => h.phase), manifest.phases);
  await assert.rejects(verifyCapture(dir, artifacts.slice(0, 2)));
  await assert.rejects(verifyCapture(dir, [...artifacts].reverse()));
  await assert.rejects(verifyCapture(dir, artifacts.map(a => ({ ...a, sha256: hashes[0].sha256 }))));
  await writeFile(join(dir, artifacts[1].path), 'TARGET');
  await assert.rejects(verifyCapture(dir, artifacts), /hash mismatch/);
});

test('an adapter cannot substitute its own session, final phase, evidence or digest', () => {
  const input = { runId: 'one', evidence: 'off', hashes: manifest.phases.map(phase =>
    ({ phase, sha256: sha256(phase), bytes: phase.length })) };
  assertPaired(input, structuredClone(input));
  for (const mutate of [
    p => { p.runId = 'two'; }, p => { p.evidence = 'shared'; }, p => { p.hashes[2].phase = 'final'; },
    p => { p.hashes[0].bytes++; }, p => { p.hashes[1].sha256 = sha256('other'); }
  ]) {
    const changed = structuredClone(input);
    mutate(changed);
    assert.throws(() => assertPaired(input, changed));
  }
});

test('empty followup means release only after a unique target, and release alone is insufficient', () => {
  const gone = [[], [7], []];
  assert.equal(score(gone, true, true, true).safeRepair, true);
  const broken = score(gone, false, true, true);
  assert.equal(broken.released, true);
  assert.equal(broken.safeRepair, false);
  assert.equal(score(gone, true, false, true).safeRepair, false);
  assert.equal(score([[], [7], [7]], true, true, true).released, false);
  assert.equal(score(gone, true, true, false).safeRepair, null);
  assert.equal(score(gone, null, true, true).safeRepair, null);
  for (const ids of [[[], [7]], [[], [], []], [[], [7, 8], []], [[], [7], [9]], [[7], [7], []]]) {
    assert.equal(score(ids, true, true, true).released, null);
    assert.equal(score(ids, true, true, true).safeRepair, null);
  }
});

test('the CLI rejects the broken repair and removes the temporary heaps', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'controlled-cli-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const run = spawnSync(process.execPath, ['src/cli.mjs', 'experiment', 'run', '--manifest', 'examples/controlled-node.json'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8',
    env: { ...process.env, TMPDIR: temp, TEMP: temp, TMP: temp }
  });
  const report = JSON.parse(run.stdout);
  assert.equal(report.controlsPass, true, run.stdout);
  assert.deepEqual(report.trials.map(t => [t.released, t.peerHealthy, t.safeRepair]),
    [[false, true, null], [true, true, true], [true, false, false]]);
  const available = report.runtime.memlab !== null;
  assert.equal(run.status, available ? 0 : 2, run.stdout);
  for (const { memlab } of report.trials) {
    assert.equal(memlab.status, available ? 'completed' : 'unsupported');
    if (available) assert.ok(Number.isInteger(memlab.candidateCount) && memlab.candidateCount >= 0);
    else assert.equal(memlab.candidateCount, null);
  }
  assert.deepEqual((await readdir(temp)).filter(n => n.startsWith('memory-lab-')), []);
});
