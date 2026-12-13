import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { writeHeapSnapshot } from 'node:v8';
import { sha256 } from '../heap-identity.mjs';
import { checkpoints, digest } from './protocol.mjs';
import { createAdapter } from '../../experiments/controlled/render.mjs';

const { config, end, moduleSha256, buildSha256 } = JSON.parse(readFileSync(0, 'utf8'));
const { load, input, runtime } = config;
const plan = checkpoints(config, end);
const service = await createAdapter(config.build);
const report = {
  schemaVersion: '0.1.0', runId: basename(process.cwd()),
  captureKind: 'node-v8-invocations', snapshotIntegrity: 'sha256-v1',
  scenario: { name: config.scenario.id, moduleSha256, buildSha256 },
  config: { cycles: load.cycles, warmupCycles: load.warmupCycles, configHash: digest(config),
    roundSnapshots: config.checkpoints.mode === 'series' },
  runtime: { node: process.versions.node, v8: process.versions.v8, flags: process.execArgv,
    platform: process.platform, arch: process.arch, timezone: process.env.TZ },
  samples: [], artifacts: [], observations: []
};
assert.equal(process.versions.node, runtime.node);
assert.ok(global.gc);
let seed = input.seed;
function request(sample) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return { key: seed, size: input.size, sample };
}
async function point(phase, cycle) {
  const p = plan[report.samples.length];
  assert.ok(p.phase === phase && p.cycle === cycle);
  const start = performance.now();
  await wait(p.settleMs);
  for (let i = 0; i < p.gc; i++) { await wait(0); global.gc(); }
  const elapsedMs = performance.now() - start;
  if (p.capture) {
    const path = phase + '-' + cycle + '.heapsnapshot';
    const capturedAt = new Date().toISOString();
    writeHeapSnapshot(path);
    const raw = readFileSync(path);
    report.artifacts.push({ kind: 'heap-snapshot', phase, cycle, path, capturedAt,
      sha256: sha256(raw), bytes: raw.length });
  }
  report.samples.push({ ...p, elapsedMs, inFlight: service.inFlight });
}

async function batch(cycle, sample) {
  const requests = [], responses = [];
  let peak = 0;
  for (let i = 0; i < load.callsPerCycle; i += load.concurrency) {
    const { promise, resolve } = Promise.withResolvers();
    const wave = Array.from({ length: load.concurrency }, () => request(sample));
    const pending = wave.map(item => service.invoke(item, promise));
    peak = Math.max(peak, service.inFlight);
    assert.equal(service.inFlight, load.concurrency);
    if (cycle === 1 && i === 0) await point('target', 1);
    resolve();
    const outputs = await Promise.all(pending);
    assert.ok(outputs.every(Number.isSafeInteger));
    requests.push(...wave);
    responses.push(...outputs);
    assert.equal(service.inFlight, 0);
  }
  report.observations.push({ cycle, count: responses.length, peak, inFlight: service.inFlight,
    requests: digest(requests), responses: digest(responses) });
}

try {
  for (let i = 1 - load.warmupCycles; i <= 0; i++) await batch(i, load.warmupSample);
  await point('baseline', 0);
  for (let cycle = 1; cycle <= load.cycles; cycle++) {
    await batch(cycle, input.sample);
    await point(cycle === 1 ? 'final' : 'back', cycle);
  }
  await point('followup', load.cycles);
} finally {
  service.teardown();
  report.teardown = service.inFlight === 0;
}
report.status = 'completed';
writeFileSync('report.json', JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
