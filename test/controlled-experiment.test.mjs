import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { schedule, checkpoints, equalInputs, select, validate } from '../src/experiment/protocol.mjs';
import { checkCapture, drivers } from '../src/experiment/capture.mjs';
import { scan, inspectSource } from '../src/experiment/static.mjs';
import { file, read, seal, unseal } from '../src/experiment/io.mjs';
import { verify } from '../src/experiment/score.mjs';
import { inspect } from '../src/experiment/tools.mjs';
import { validateCandidateSeries, analyzeCandidateSeries } from '../src/candidates.mjs';

const manifest = () => read(file('experiments/controlled/manifest.json'));
const saved = file('experiments/controlled/evidence');
const capture = () => unseal(saved, 'capture');
const analysis = () => unseal(saved, 'analysis');
const tmp = () => mkdtempSync(join(tmpdir(), 'ml-unit-'));

test('controlled experiment expands a single change per sibling and repeats unchanged workloads', () => {
  const m = manifest(), jobs = schedule(m);
  assert.equal(jobs.length, 6);
  for (const j of jobs) {
    const expected = structuredClone(jobs[0].config);
    if (j.arm === 1) expected.build.revision = 'r2';
    if (j.arm === 2) expected.input.sample = 'preview';
    assert.deepEqual(j.config, expected);
  }
  for (const breakPlan of [
    m => { m.schemaVersion = '1.1.0'; },
    m => { m.siblings[0].seed = 17; },
    m => { m.siblings[0].vary = 'load.cycles'; },
    m => { m.siblings[1] = m.siblings[0]; },
    m => { m.load.concurrency = 4; },
    m => { m.input.expectedClass = 'example'; },
    m => { m.tools.meta.filter = 'manual'; },
    m => { m.checkpoints.target.gc = 0; },
    m => { delete m.checkpoints.final; },
    m => { m.comparison.phases = ['baseline', 'target', 'back']; }
  ]) {
    const input = manifest(); breakPlan(input);
    assert.throws(() => validate(input));
  }
});

test('wrong labels, hashes, evidence and longitudinal inputs are refused even if counts look equal', () => {
  const { meta, memory, native } = analysis().analyses[0];
  assert.doesNotThrow(() => equalInputs(meta, memory));
  assert.throws(() => equalInputs(meta, native));
  for (const mutate of [
    x => { x.inputs[2].phase = 'final'; },
    x => { x.inputs[2].cycle = 1; },
    x => { x.inputs[0].sha256 = '0'.repeat(64); },
    x => { x.inputs.pop(); },
    x => { x.runId = 'different'; },
    x => { x.evidence = { mode: 'shared', sha256: 'a'.repeat(64) }; }
  ]) {
    const changed = structuredClone(memory); mutate(changed);
    assert.throws(() => equalInputs(meta, changed));
  }
  const wrong = memory.inputs.map(i => i.sha256).reverse();
  assert.throws(() => inspect('memory', { result: { inputs: wrong, groups: [] } }, memory.inputs, memory.version));
});

test('seal, GC, phase sequence, response and sibling controls reject real record mutations', () => {
  for (const mutate of [
    c => { c.trials[1].job.config.input.seed++; },
    c => { c.trials[0].report.samples[1].gc++; },
    c => { c.trials[0].report.samples[1].inFlight = 0; },
    c => { c.trials[0].report.artifacts.splice(2, 1); },
    c => { c.trials[0].report.artifacts.at(-1).cycle = 1; },
    c => { c.trials[0].report.artifacts[1].sha256 = c.trials[0].report.artifacts[2].sha256; },
    c => { c.trials[1].report.observations[0].responses = 'c'.repeat(64); },
    c => { c.trials[1].report.scenario.buildSha256 = c.trials[0].report.scenario.buildSha256; },
    c => { c.trials[0].report.teardown = false; }
  ]) {
    const value = capture(); mutate(value);
    assert.throws(() => checkCapture(value));
  }
  const dir = tmp();
  try {
    seal(dir, 'capture', capture());
    writeFileSync(join(dir, 'capture.json'), '{}');
    assert.throws(() => unseal(dir, 'capture'), /digest mismatch/);
  } finally { rmSync(dir, { recursive: true }); }
});

test('targets, first returns, subsequent returns and followups cannot substitute for one another', () => {
  const m = manifest(), config = schedule(m)[0].config;
  const report = capture().trials[0].report;
  const first = select(report, { phases: ['baseline', 'target', 'final'] }, 'meta');
  const last = select(report, m.comparison, 'meta');
  assert.equal(first.at(-1).cycle, 1);
  assert.equal(last.at(-1).cycle, 3);
  assert.notEqual(first.at(-1).sha256, last.at(-1).sha256);
  config.checkpoints.mode = 'triplet';
  assert.deepEqual(checkpoints(config, 'followup').filter(p => p.capture).map(p => p.phase), m.comparison.phases);
  assert.throws(() => select({ artifacts: report.artifacts.slice(0, -1) }, m.comparison, 'memory'));
});

test('native series pins every input and rejects bytes before parsing them', async () => {
  const dir = tmp();
  try {
    const points = [0, 1, 2, 3].map(cycle => ({ phase: cycle ? 'back' : 'baseline', cycle,
      path: cycle + '.heapsnapshot', sha256: 'a'.repeat(64) }));
    const series = { schemaVersion: '0.1.0', identity: { kind: 'same-isolate', asserted: true, statement: 'test' },
      rootIds: [1], points };
    const path = join(dir, 'series.json');
    writeFileSync(path, JSON.stringify(series));
    writeFileSync(join(dir, points[0].path), 'wrong bytes');
    await assert.rejects(analyzeCandidateSeries(path), /snapshot changed/);
    delete points[1].sha256;
    assert.throws(() => validateCandidateSeries(series), /SHA-256/);
  } finally { rmSync(dir, { recursive: true }); }
});

test('portable SPA contract drives a fake page, checks A on every return and refuses unchanged B', async () => {
  const execute = await drivers['spa-aba'].contract();
  const load = manifest().load;
  const page = { state: 'A', visits: 0 };
  const scenario = {
    setup: async p => { p.state = 'A'; },
    action: async p => { p.visits++; return { view: p.state = 'B' }; },
    back: async p => { p.state = 'A'; },
    assertBaseline: async p => ({ view: p.state }),
    followup: async () => {}
  };
  const phases = [];
  await execute(scenario, page, load, (p, i) => phases.push([p, i]));
  assert.equal(page.visits, 4);
  assert.deepEqual(phases, [['baseline', 0], ['target', 1], ['final', 1], ['back', 2], ['back', 3], ['followup', 3]]);
  await assert.rejects(execute({ ...scenario, back: async () => {} }, page, load, () => {}), /does not match/);
  await assert.rejects(execute({ ...scenario, action: async () => ({ view: 'A' }) }, page, load, () => {}), /B-state/);
  await assert.rejects(execute({ ...scenario, followup: null }, page, load, () => {}), /Missing scenario/);
});

test('static-only source checks distinguish scope shadowing, local attempts and possible transfers', () => {
  const output = inspectSource(file('experiments/controlled/ownership.ts'));
  assert.equal(output.integrated, false);
  assert.deepEqual(output.findings.map(f => f.status),
    ['suspect', 'paired', 'unknown', 'unknown', 'unknown', 'unknown', 'suspect', 'unknown']);
  assert.equal(output.findings[1].release.line, 13);
  const classify = code => scan('function task(stream) { const h = stream.subscribe(cb); ' + code + ' }', 'input.js')[0].status;
  assert.equal(classify('h.unsubscribe()'), 'paired');
  for (const code of ['return {h}', 'eval("h")', 'transfer(h)', 'h?.unsubscribe()', 'if (x) h.unsubscribe()',
    'doWork(); h.unsubscribe()', 'try {} finally { if(ok) h.unsubscribe() }']) assert.equal(classify(code), 'unknown');
  assert.throws(() => scan('function bad( {', 'bad.ts'), /Syntax/);
});

test('offline machine reports, scoring and held-out key agree with six isolated captures', () => {
  const summary = verify(saved), c = capture();
  assert.equal(summary.trials.length, 6);
  assert.equal(summary.comparativeVerdict, null);
  assert.deepEqual(c.manifest, manifest());
  for (const t of summary.trials) {
    assert.equal(t.triplet, 'verified-same-input');
    assert.ok(t.matched);
    assert.equal(t.findings.meta.sampledIdentityOverlap, null);
    assert.equal(t.findings.native.at, 'back');
    assert.equal(t.points.at(-1).observed, t.arm === 0 ? 18 : 0);
  }
  const visible = JSON.stringify(c.trials.map(t => t.report));
  assert.doesNotMatch(visible, /RenderFrame|Dispatcher|oracle|expectation|staticHints/);
  assert.ok(!readFileSync(join(saved, 'analysis.json'), 'utf8').includes('oracle.json'));
});
