import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { hash, read, sources, seal, unseal } from './io.mjs';
import { execute } from './tools.mjs';
import { equalInputs, digest } from './protocol.mjs';
import { plan, binding, checkTrial, fixture } from './controls-protocol.mjs';
import { measureTriplet, scoreControls } from './controls-score.mjs';

function code() {
  return { worker: hash(fixture('worker.mjs')), ...Object.fromEntries(['r1', 'r2', 'r3'].map(k => [k, hash(fixture(k + '.ts'))])) };
}

function collectOne(root, job, base, manifest) {
  const folder = mkdtempSync(join(root, 'sample-'));
  const driver = spawnSync(process.execPath, [...base.runtime.flags, fixture('worker.mjs')], {
    cwd: folder, encoding: 'utf8', timeout: 45000, env: { TZ: base.runtime.timezone },
    input: JSON.stringify({ ...job, name: undefined, repeat: undefined, timeoutMs: manifest.timeoutMs,
      checkpoints: base.checkpoints, seed: base.input.seed, size: base.input.size })
  });
  if (driver.status !== 0) throw Error(driver.error?.message || driver.stderr.slice(-1000));
  const path = join(folder, 'report.json');
  const trial = { job, report: read(path), reportSha256: hash(path), observed: JSON.parse(driver.stdout) };
  checkTrial(trial, job, base);
  return trial;
}

export function verifyControls(directory) {
  const record = unseal(directory, 'controls');
  const outputs = JSON.parse(gunzipSync(readFileSync(join(directory, 'engines.json.gz')), { maxOutputLength: 32 * 1024 ** 2 }));
  const proof = unseal(directory, 'proof');
  const saved = unseal(directory, 'review');
  assert.deepEqual(saved, scoreControls(record, outputs, proof));
  return { status: saved.status, directory, workers: record.trials.length,
    snapshots: record.trials.reduce((n, t) => n + t.report.artifacts.length, 0),
    pairedInputs: outputs.filter(Boolean).length, comparativeVerdict: null };
}

export async function runControls(manifest, output) {
  const { base, jobs } = plan(manifest);
  assert.equal(base.runtime.node, process.versions.node);
  mkdirSync(resolve(output), { recursive: true });
  const directory = realpathSync(mkdtempSync(join(resolve(output), 'paired-controls-')));
  const raw = mkdtempSync(join(directory, 'raw-'));
  const contract = read(fixture('contract.json'));
  const record = { manifest, base, contract, contractHash: digest(contract),
    code: code(), sources: sources(), oracleHash: hash(fixture('oracle.json')), trials: [] };
  try {
    for (const job of jobs) {
      const t = collectOne(raw, job, base, manifest);
      t.binding = binding(t, manifest, contract, record.code);
      record.trials.push(t);
    }
    assert.deepEqual(code(), record.code);
    seal(directory, 'controls', record);
    const outputs = [];
    for (const t of record.trials) {
      if (!t.job.capture) { outputs.push(null); continue; }
      const arms = {};
      for (const name of ['meta', 'memory']) {
        // No telemetry or answer files go to either engine.
        const arm = await execute(raw, { report: t.report, reportSha256: t.reportSha256 },
          { manifest: base, sources: record.sources }, name);
        arms[name] = { ...arm, context: { raw: t.binding.raw, source: t.binding.source } };
      }
      equalInputs(arms.meta, arms.memory);
      outputs.push(arms);
    }
    assert.deepEqual(record.sources, sources());
    writeFileSync(join(directory, 'engines.json.gz'), gzipSync(JSON.stringify(outputs)), { flag: 'wx' });
    const key = fixture('oracle.json');
    assert.equal(hash(key), record.oracleHash);
    const { family } = read(key);
    const proofs = record.trials.map(t => measureTriplet(raw, t, family));
    seal(directory, 'proof', proofs);
    seal(directory, 'review', scoreControls(record, outputs, proofs));
    return verifyControls(directory);
  } finally { rmSync(raw, { recursive: true, force: true }); }
}
