import assert from 'node:assert/strict';
import { sha256 } from '../heap-identity.mjs';
import { sameInputHashes } from '../capture-evidence.mjs';

export const phases = ['baseline', 'target', 'final', 'back', 'followup'];
export const digest = data => sha256(JSON.stringify(data));
const exact = (value, keys) => assert.deepEqual(Object.keys(value).sort(), keys.split(' ').sort(), 'Missing or extra manifest fields: ' + keys);
const count = (value, lo, hi) => assert.ok(Number.isSafeInteger(value) && value >= lo && value <= hi, 'Out of range: ' + value);
const allowed = { 'build.revision': ['r1', 'r2'], 'input.sample': ['export', 'preview'] };

export function validate(m) {
  exact(m, 'schemaVersion scenario build runtime input load checkpoints siblings comparison tools');
  assert.equal(m.schemaVersion, '1.0.0');
  assert.ok(['node-invoke', 'spa-aba'].includes(m.scenario.driver));
  assert.deepEqual(m.scenario, { driver: m.scenario.driver, id: 'render', version: '1.0.0' });
  assert.deepEqual(m.build, { id: 'local-render', version: '1.0.0', revision: 'r1' });
  assert.match(m.runtime.node, /^24\.\d+\.\d+$/);
  assert.deepEqual(m.runtime, { node: m.runtime.node, flags: ['--expose-gc'], timezone: 'UTC' });
  exact(m.input, 'sample seed size');
  assert.equal(m.input.sample, 'export');
  count(m.input.seed, 0, 0xffffffff);
  count(m.input.size, 1, 1024);
  const l = m.load;
  exact(l, 'callsPerCycle concurrency warmupCycles warmupSample cycles repetitions');
  assert.equal(l.warmupSample, 'preview');
  count(l.callsPerCycle, 1, 128);
  count(l.concurrency, 1, l.callsPerCycle);
  assert.equal(l.callsPerCycle % l.concurrency, 0, 'Unequal request waves');
  count(l.cycles, 1, 5);
  count(l.warmupCycles, 0, 3);
  count(l.repetitions, 1, 5);
  exact(m.checkpoints, 'mode ' + phases.join(' '));
  assert.ok(['series', 'triplet'].includes(m.checkpoints.mode));
  for (const phase of phases) {
    const p = m.checkpoints[phase];
    exact(p, 'settleMs gc');
    count(p.settleMs, 0, 2000); count(p.gc, 1, 5);
  }
  assert.ok(Array.isArray(m.siblings) && m.siblings.length <= 2);
  assert.equal(new Set(m.siblings.map(v => v.vary)).size, m.siblings.length);
  for (const entry of m.siblings) {
    exact(entry, 'vary value');
    assert.ok(Object.hasOwn(allowed, entry.vary) && entry.value === allowed[entry.vary][1], 'Unregistered sibling factor');
  }
  exact(m.comparison, 'phases evidence');
  const end = m.comparison.phases[2];
  assert.ok(['final', 'followup'].includes(end));
  assert.deepEqual(m.comparison.phases, ['baseline', 'target', end]);
  assert.ok(['off', 'shared'].includes(m.comparison.evidence));
  assert.deepEqual(m.tools, {
    meta: { version: '2.0.6', api: 'findLeaksBySnapshotFilePaths', consoleMode: 'SILENT' },
    memory: { version: '0.1.0', adapter: 'triplet-screen', rootIds: [1] },
    native: { version: '0.1.0', command: 'candidates', rootIds: [1] }
  }, 'Unsupported tool configuration');
  return m;
}

// No sibling overrides outside the single named axis. Re-expand every time a
// stage is reopened, rather than trusting the parameter copy in its output.
export function schedule(m) {
  validate(m);
  const { siblings, tools, comparison, schemaVersion, ...controls } = m;
  const jobs = [];
  for (let repeat = 0; repeat < m.load.repetitions; repeat++) {
    for (const [arm, change] of [null, ...siblings].entries()) {
      const config = structuredClone(controls);
      if (change) {
        const [section, field] = change.vary.split('.');
        config[section][field] = change.value;
      }
      jobs.push({ arm, repeat, change, config });
    }
  }
  return jobs;
}

export function checkpoints(config, end) {
  const all = [{ phase: 'baseline', cycle: 0 }, { phase: 'target', cycle: 1 }];
  for (let cycle = 1; cycle <= config.load.cycles; cycle++)
    all.push({ phase: cycle === 1 ? 'final' : 'back', cycle });
  all.push({ phase: 'followup', cycle: config.load.cycles });
  return all.map(p => ({ ...p, ...config.checkpoints[p.phase],
    capture: config.checkpoints.mode === 'series' || ['baseline', 'target', end].includes(p.phase) }));
}

export function validateReport(report, job, m) {
  const plan = checkpoints(job.config, m.comparison.phases[2]);
  assert.equal(report.status, 'completed');
  assert.equal(report.snapshotIntegrity, 'sha256-v1');
  assert.equal(report.config.configHash, digest(job.config));
  assert.deepEqual(report.samples.map(({ phase, cycle, gc, settleMs, capture }) =>
    ({ phase, cycle, gc, settleMs, capture })), plan, 'Checkpoint or GC schedule differs');
  assert.deepEqual(report.artifacts.map(({ phase, cycle }) => ({ phase, cycle })),
    plan.filter(p => p.capture).map(({ phase, cycle }) => ({ phase, cycle })), 'Snapshot phases or cycles differ');
  assert.equal(new Set(report.artifacts.map(a => a.sha256)).size, report.artifacts.length, 'Duplicate heap');
  for (const a of report.artifacts) {
    assert.ok(a.kind === 'heap-snapshot' && a.bytes > 0 && /^[a-f0-9]{64}$/.test(a.sha256));
    assert.equal(a.path, a.phase + '-' + a.cycle + '.heapsnapshot');
  }
  assert.equal(report.runtime.node, job.config.runtime.node);
  assert.deepEqual(report.runtime.flags, job.config.runtime.flags);
  assert.equal(report.runtime.timezone, job.config.runtime.timezone);
  assert.ok(report.teardown);
  const l = job.config.load;
  for (const s of report.samples) assert.equal(s.inFlight, s.phase === 'target' ? l.concurrency : 0, 'Wrong active load');
  assert.equal(report.observations.length, l.cycles + l.warmupCycles);
  for (const [i, o] of report.observations.entries()) {
    assert.equal(o.cycle, i + 1 - l.warmupCycles);
    assert.ok(o.count === l.callsPerCycle && o.peak === l.concurrency && o.inFlight === 0);
    assert.match(o.requests, /^[a-f0-9]{64}$/);
    assert.match(o.responses, /^[a-f0-9]{64}$/);
  }
}

export const inputOf = ({ phase, cycle, sha256, bytes }) => ({ phase, cycle, sha256, bytes });
export function select(report, comparison, name) {
  const files = report.artifacts;
  if (name === 'native') return files.filter(a => a.phase !== 'target').map(inputOf);
  return comparison.phases.map(phase => {
    const hits = files.filter(a => a.phase === phase);
    assert.equal(hits.length, 1, 'Missing or repeated ' + phase);
    return inputOf(hits[0]);
  });
}

export function equalInputs(left, right) {
  assert.equal(left.runId, right.runId, 'Different capture');
  assert.equal(left.profile, 'triplet');
  assert.equal(right.profile, 'triplet');
  assert.ok(sameInputHashes(left.inputs, right.inputs), 'Unequal phases, bytes or hashes');
  assert.deepEqual(left.inputs, right.inputs, 'Unequal cycles');
  assert.ok(left.evidence && right.evidence);
  assert.deepEqual(left.evidence, right.evidence, 'Unequal evidence');
  if (left.evidence.mode === 'shared') assert.match(left.evidence.sha256, /^[a-f0-9]{64}$/);
  else assert.deepEqual(left.evidence, { mode: 'off' });
}
