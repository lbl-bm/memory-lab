import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { schedule, validateReport, digest } from './protocol.mjs';
import { file, hash, read, sources, seal, unseal, checkRaw } from './io.mjs';

function invoke(folder, job, end, moduleSha256, buildSha256) {
  const flags = job.config.runtime.flags;
  const script = 'src/experiment/node-capture.mjs';
  const worker = spawnSync(process.execPath, [...flags, file(script)], {
    cwd: folder, env: { TZ: job.config.runtime.timezone }, timeout: 120000, encoding: 'utf8',
    input: JSON.stringify({ config: job.config, end, moduleSha256, buildSha256 })
  });
  if (worker.status !== 0) throw Error(worker.error?.message ?? worker.stderr.slice(-1200) ?? 'Capture failed');
  return ['node', ...flags, script];
}

export const drivers = {
  'node-invoke': { collect: invoke },
  'spa-aba': { contract: async () => (await import('./spa-aba.mjs')).exerciseABA }
};

export function checkCapture(capture) {
  const m = capture.manifest;
  const jobs = schedule(m);
  assert.equal(capture.manifestHash, digest(m));
  assert.equal(capture.trials.length, jobs.length);
  assert.equal(capture.sources.node, m.runtime.node);
  const ids = new Set();
  for (const [i, t] of capture.trials.entries()) {
    assert.deepEqual(t.job, jobs[i], 'Unplanned sibling or repeat drift');
    assert.match(t.report.runId, /^sample-[a-zA-Z0-9]{6}$/);
    assert.ok(!ids.has(t.report.runId), 'Duplicate trial');
    ids.add(t.report.runId);
    validateReport(t.report, t.job, m);
    for (const k of ['platform', 'arch', 'v8']) assert.equal(t.report.runtime[k], capture.sources[k]);
    assert.equal(t.report.scenario.moduleSha256, capture.sources.files['experiments/controlled/render.mjs']);
    assert.equal(t.report.scenario.buildSha256, capture.sources.files['experiments/controlled/' + t.job.config.build.revision + '.mjs']);
    const observations = t.report.observations;
    const ref = capture.trials[0].report.observations;
    // The same seed must produce identical outputs for both revisions. The
    // differing sample changes routing, but not the computed report values.
    assert.deepEqual(observations.map(o => o.responses), ref.map(o => o.responses), 'Functional responses differ');
    const peer = capture.trials.find(r => r.job.config.input.sample === t.job.config.input.sample);
    assert.deepEqual(observations, peer.report.observations, 'Invocations drifted');
  }
}

export function reopen(root) {
  const capture = unseal(root, 'capture');
  checkCapture(capture);
  assert.deepEqual(capture.sources, sources(), 'Build, dependency or runtime drift');
  for (const t of capture.trials) checkRaw(root, t);
  return capture;
}

export function collect(manifestPath, output, temporary = false) {
  const m = read(manifestPath), jobs = schedule(m);
  const driver = drivers[m.scenario.driver];
  if (!driver.collect) return { status: 'unsupported', reason: 'SPA contract only. No browser driver invoked.' };
  const build = sources();
  assert.equal(m.runtime.node, build.node, 'Runtime pin does not match');
  const root = resolve(output);
  mkdirSync(root, { recursive: true });
  const directory = realpathSync(mkdtempSync(join(root, 'controlled-')));
  try {
    return acquire(directory, manifestPath, m, jobs, driver, build);
  } catch (err) {
    if (temporary) rmSync(directory, { recursive: true, force: true });
    throw err;
  }
}

function acquire(directory, manifestPath, m, jobs, driver, build) {
  const capture = { schemaVersion: m.schemaVersion, manifest: m, manifestHash: digest(m),
    manifestFileHash: hash(manifestPath), sources: build, trials: [],
    oracleHash: hash(file('experiments/controlled/oracle.json')) };
  for (const job of jobs) {
    const folder = mkdtempSync(join(directory, 'sample-'));
    const command = driver.collect(folder, job, m.comparison.phases[2], build.files['experiments/controlled/render.mjs'],
      build.files['experiments/controlled/' + job.config.build.revision + '.mjs']);
    const report = read(join(folder, 'report.json'));
    assert.equal(report.runId, basename(folder));
    capture.trials.push({ job, command, report, reportSha256: hash(join(folder, 'report.json')) });
  }
  checkCapture(capture);
  assert.deepEqual(build, sources());
  assert.equal(capture.manifestFileHash, hash(manifestPath));
  seal(directory, 'capture', capture);
  return { status: 'completed', directory, trials: jobs.length };
}
