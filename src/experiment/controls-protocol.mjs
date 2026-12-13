import assert from 'node:assert/strict';
import { digest, validate, equalInputs, select } from './protocol.mjs';
import { file, read, hash } from './io.mjs';
import { inspect, reason } from './tools.mjs';

export const fixture = name => file('experiments/controls/' + name);
const changes = { fixed: ['reference', 'revision', 'r2'], broad: ['fixed', 'revision', 'r3'],
  normal: ['reference', 'sample', 'preview'], late: ['fixed', 'gate', 'timeout'],
  early: ['reference', 'born', 'before'], earlyFixed: ['early', 'revision', 'r2'],
  noProbe: ['reference', 'probe', false], unwarmed: ['reference', 'warmed', false], fresh: ['unwarmed', 'worker', 'fresh'] };

export function plan(m) {
  assert.equal(m.schemaVersion, '1.1.0');
  assert.equal(m.scenario, 'paired-invocations');
  assert.equal(m.base, 'controlled/manifest.json');
  assert.equal(m.baseSha256, hash(file('experiments/' + m.base)));
  const base = validate(read(file('experiments/' + m.base)));
  assert.deepEqual(m.reference, { revision: 'r1', sample: 'export', born: 'after', gate: 'ready', worker: 'reused', warmed: true, probe: true });
  assert.deepEqual(m.source, { workspace: 'off', sourceMaps: 'off' });
  assert.deepEqual(m.evidence, ['raw-actions', 'runtime', 'manual']);
  assert.ok(Number.isSafeInteger(m.timeoutMs) && m.timeoutMs >= 10 && m.timeoutMs <= 500);
  assert.deepEqual(Object.keys(m).sort(), ['base','baseSha256','captureFirstRepeat','changes','evidence',
    'reference','scenario','schemaVersion','source','timeoutMs']);
  const arms = new Map([['reference', m.reference]]);
  for (const [name, parent, key, value, ...rest] of m.changes) {
    assert.ok(Object.hasOwn(changes, name) && !arms.has(name) && arms.has(parent));
    assert.deepEqual([parent, key, value, ...rest], changes[name], 'Unplanned variable');
    arms.set(name, { ...arms.get(parent), [key]: value });
  }
  assert.equal(arms.size, Object.keys(changes).length + 1);
  assert.deepEqual(m.captureFirstRepeat, ['reference', 'fixed', 'early', 'earlyFixed', 'noProbe']);
  const jobs = [];
  for (let repeat = 0; repeat < base.load.repetitions; repeat++) {
    for (const [name, config] of arms) {
      const cycles = Array.from({ length: base.load.cycles }, (_, i) => i + 1);
      const fresh = config.worker === 'fresh';
      for (const group of fresh ? cycles.map(n => [n]) : [cycles])
        jobs.push({ name, config, cycles: group, repeat, warmup: config.warmed ? base.load.warmupCycles : 0,
          capture: repeat === 0 && m.captureFirstRepeat.includes(name) });
    }
  }
  return { base, jobs };
}

export function checkTrial(t, job, base) {
  assert.deepEqual(t.job, job);
  assert.match(t.report.runId, /^sample-[a-zA-Z0-9]{6}$/);
  assert.ok(t.observed.teardown);
  assert.equal(t.observed.node, base.runtime.node);
  assert.deepEqual(t.observed.flags, base.runtime.flags);
  assert.equal(t.observed.events !== null, job.config.probe);
  assert.deepEqual(t.observed.rows.map(r => r.cycle), job.cycles);
  const wanted = [['baseline', 0], ['target', job.cycles[0]], ...job.cycles.flatMap((n, i) =>
    [[i === 0 ? 'final' : 'back', n], ['back', n], ['followup', n]])];
  assert.deepEqual(t.report.samples.map(p => [p.phase, p.cycle, p.settleMs, p.gc]),
    wanted.map(([phase, n]) => [phase, n, base.checkpoints[phase].settleMs, base.checkpoints[phase].gc]));
  assert.deepEqual(t.report.observations, t.observed.rows.map(({ cycle, status }) =>
    ({ cycle, action: 'open/close/await', completion: status })));
  const arts = t.report.artifacts;
  assert.deepEqual(arts.map(a => [a.phase, a.cycle]), job.capture ? [['baseline', 0], ['target', 1],
    ['followup', base.load.cycles]] : []);
  assert.equal(new Set(arts.map(a => a.sha256)).size, arts.length);
  for (const a of arts) {
    assert.equal(a.path, a.phase + '-' + a.cycle + '.heapsnapshot');
    assert.ok(a.bytes > 0 && /^[a-f0-9]{64}$/.test(a.sha256));
  }
  for (const [i, r] of t.observed.rows.entries()) {
    assert.equal(r.status, job.config.gate === 'ready' ? 'completed' : 'timeout');
    for (const field of ['closed', 'afterWait', 'settled']) {
      assert.equal(r[field].length, i + 1);
      assert.ok(r[field].every(v => typeof v === 'boolean'));
    }
    assert.equal(r.closed.at(-1), true, 'Pending export must still own the target');
    const key = base.input.seed + r.cycle;
    const expected = Array.from({ length: base.input.size }, (_, n) => (key + n) % 97).reduce((a, b) => a + b, 0);
    assert.equal(r.response, expected);
  }
}

export function binding(t, m, contract, sources) {
  const raw = { id: t.report.runId, artifacts: t.report.artifacts, actions: t.report.observations,
    schedule: t.report.samples, source: m.source, implementation: sources[t.job.config.revision],
    worker: sources.worker };
  return { raw: digest(raw), runtime: t.observed.events ? digest(t.observed.events) : null,
    manual: digest(contract), source: m.source };
}

// Hypothesis and observed event log stay separate. No heap identities, expected
// outcomes or release labels are passed to this projection.
export function projectEvents(events, prefix, contract = null) {
  if (!events) return null;
  assert.ok(Number.isInteger(prefix) && prefix > 0 && prefix <= events.length);
  const active = new Map(), closed = new Set(), completed = new Set();
  for (const e of events.slice(0, prefix)) {
    if (e.op === 'on') { assert.ok(!active.has(e.key)); active.set(e.key, e.scope); }
    else if (e.op === 'off') assert.ok(active.delete(e.key));
    else if (e.op === 'close') closed.add(e.scope);
    else { assert.equal(e.op, 'complete'); assert.ok(closed.has(e.scope)); completed.add(e.scope); }
  }
  if (!contract) return { active: active.size, overdue: null };
  assert.deepEqual(contract, { version: 1, authority: 'synthetic-manual', resource: 'subscription',
    deadline: 'owner-closed-and-task-complete', scope: 'invocation', sibling: 'session' });
  return { active: active.size, overdue: [...active.values()].filter(id => Number.isInteger(id) &&
    closed.has(id) && completed.has(id)).length };
}

export function checkTools(t, base, outputs, source) {
  if (!t.job.capture) { assert.equal(outputs, null); return; }
  equalInputs(outputs.meta, outputs.memory);
  for (const name of ['meta', 'memory']) {
    const record = outputs[name];
    assert.equal(record.runId, t.report.runId);
    assert.deepEqual(record.inputs, select(t.report, base.comparison, name));
    assert.deepEqual(record.settings, base.tools[name]);
    assert.deepEqual(record.evidence, { mode: 'off' });
    assert.deepEqual(record.context, source);
    if (record.status === 'unsupported' || record.status === 'failed') {
      assert.equal(record.count, null); continue;
    }
    assert.equal(record.machineSha256, digest(record.data));
    const result = inspect(name, record.data, record.inputs, record.version);
    assert.equal(result.count, record.count);
    assert.equal(result.completion, record.completion);
    for (const mode of ['runtime', 'manual'])
      assert.ok(reason({ ...record, evidence: { mode } }), 'Cannot assume sidecar support');
  }
}
