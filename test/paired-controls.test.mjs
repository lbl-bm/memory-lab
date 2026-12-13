import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { file, read, hash, unseal } from '../src/experiment/io.mjs';
import { suggest } from '../src/experiment/suggest.mjs';
import { scanDirectory } from '../src/experiment/static-directory.mjs';
import { plan, fixture, projectEvents, checkTools } from '../src/experiment/controls-protocol.mjs';
import { verifyControls } from '../src/experiment/controls.mjs';
import { exerciseABA } from '../src/experiment/spa-aba.mjs';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

const evidence = fixture('evidence');
const config = () => read(fixture('manifest.json'));
const scratch = fn => {
  const dir = mkdtempSync(join(tmpdir(), 'controls-test-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true }); }
};

test('one knob per arm, with separate no-warmup and process reset controls', () => {
  const { jobs } = plan(config());
  assert.equal(jobs.length, 24);
  assert.equal(jobs.filter(j => j.capture).length, 5);
  const fresh = jobs.filter(j => j.name === 'fresh');
  assert.ok(fresh.every(j => !j.warmup && j.cycles.length === 1));
  assert.equal(fresh.length, 6);
  const cold = jobs.find(j => j.name === 'unwarmed');
  assert.deepEqual({ ...cold.config, worker: 'fresh' }, fresh[0].config);
  for (const change of [
    m => { m.reference.extra = 'hint'; }, m => { m.source.sourceMaps = 'on'; },
    m => { m.changes[0][2] = 'worker'; }, m => { m.baseSha256 = '0'.repeat(64); },
    m => { m.captureFirstRepeat.pop(); }, m => { m.evidence.pop(); }
  ]) {
    const m = config(); change(m); assert.throws(() => plan(m));
  }
});

test('close alone cannot expire a subscription while the task is pending', () => {
  const contract = read(fixture('contract.json'));
  const log = [{ op: 'on', key: 1, scope: 'session' }, { op: 'on', key: 2, scope: 1 },
    { op: 'close', scope: 1 }, { op: 'complete', scope: 1 }, { op: 'off', key: 2 }];
  assert.equal(projectEvents(null, null, contract), null);
  assert.deepEqual(projectEvents(log, 3, contract), { active: 2, overdue: 0 });
  assert.deepEqual(projectEvents(log, 4), { active: 2, overdue: null });
  assert.deepEqual(projectEvents(log, 4, contract), { active: 2, overdue: 1 });
  assert.deepEqual(projectEvents(log, 5, contract), { active: 1, overdue: 0 });
  assert.throws(() => projectEvents(log, 4, { ...contract, deadline: 'close' }));
  assert.throws(() => projectEvents([{ op: 'complete', scope: 1 }], 1));
});

test('source-bound suggestions never run, guess missing actions or accept stale mappings', () => scratch(dir => {
  const source = fixture('r1.ts'), mapping = fixture('node-map.json');
  const node = suggest(source, mapping);
  assert.deepEqual(node, read(join(evidence, 'node-suggestion.json')));
  assert.equal(node.executed, false);
  assert.equal(node.steps.action.mode, 'export');
  assert.equal(node.steps.control.mode, 'preview');
  assert.equal(suggest(source).steps, null);
  assert.equal(suggest(fixture('r2.ts')).status, 'abstain');
  const stale = join(dir, 'map.json');
  for (const field of ['sourceHash', 'line', 'manifestSha256', 'guard']) {
    writeFileSync(stale, JSON.stringify({ ...read(mapping), [field]: 'wrong' }));
    assert.throws(() => suggest(source, stale));
  }
  writeFileSync(stale, JSON.stringify({ ...read(mapping), input: null }));
  assert.equal(suggest(source, stale).steps, null);
}));

test('SPA instructions drive the ABA contract on a fake page only', async () => {
  const scenario = suggest(fixture('panel.ts'), fixture('spa-map.json'));
  assert.deepEqual(scenario, read(join(evidence, 'spa-suggestion.json')));
  assert.equal(scenario.executed, false);
  const { steps } = scenario;
  const checkpoints = [];
  await exerciseABA({
    setup(p) { p.route = steps.setup; },
    action(p) { assert.equal(p.route, '/docs/A'); p.route = steps.expect[0]; return { route: p.route }; },
    back(p) { assert.equal(p.route, '/docs/A?panel=history'); p.route = steps.setup; },
    assertBaseline(p) { return { route: p.route }; },
    followup(p) { assert.equal(p.route, steps.setup); }
  }, {}, { cycles: steps.cycles, warmupCycles: 1 }, (phase, cycle) => checkpoints.push([phase, cycle]));
  assert.deepEqual(checkpoints, [['baseline', 0], ['target', 1], ['final', 1], ['back', 2], ['back', 3], ['followup', 3]]);
});

test('directory scanner skips declarations, handles escaped identifiers and reports parse errors', () => scratch(dir => {
  const source = String.raw`function f(s: Stream) { const h = s.subscr\u0069be(cb) }`;
  writeFileSync(join(dir, 'escaped.ts'), source);
  writeFileSync(join(dir, 'nothing.ts'), 'export const answer = 1');
  writeFileSync(join(dir, 'skip.d.ts'), source);
  mkdirSync(join(dir, 'node_modules'));
  writeFileSync(join(dir, 'node_modules', 'skip.ts'), source);
  const all = scanDirectory(dir), filtered = scanDirectory(dir, 'subscribe');
  assert.equal(all.totals.files, 2);
  assert.equal(filtered.totals.programs, 1);
  assert.equal(filtered.totals.suspect, 1);
  assert.deepEqual(all.findings, filtered.findings);
  writeFileSync(join(dir, 'bad.ts'), 'function bad( {');
  assert.equal(scanDirectory(dir).status, 'failed');
}));

test('stored scale record binds the scanner and identical inputs across measured passes', () => {
  const scale = read(join(evidence, 'scale.json'));
  assert.equal(scale.scanner, hash(file('src/experiment/static.mjs')));
  assert.equal(scale.directory, hash(file('src/experiment/static-directory.mjs')));
  assert.equal(scale.generator, hash(fixture('scale.mjs')));
  const corpus = scale.samples.filter(t => t.label === 'generated');
  assert.equal(corpus.length, 3);
  assert.ok(corpus.every(t => t.totals.nonblankLines >= 1e6 && t.checkedLabels === 82 && t.timings.peakRssKiB > 0));
  assert.equal(new Set(corpus.map(t => t.corpusSha256)).size, 1);
  assert.equal(new Set(corpus.map(t => t.findingHash)).size, 1);
});

test('paired records reject a broad cleanup, preserve timeout uncertainty and confirm the baseline exception', () => {
  const result = verifyControls(evidence);
  assert.equal(result.status, 'completed');
  assert.equal(result.pairedInputs, 5);
  const { rows } = unseal(evidence, 'review');
  const arm = name => rows.find(r => r.name === name);
  assert.deepEqual(arm('reference').result.map(r => r.residual), [1, 2, 3]);
  assert.ok(arm('fixed').result.every(r => r.sibling && r.residual === 0));
  assert.ok(arm('broad').result.every(r => !r.sibling && r.outcome === 'sibling-broken' && r.residual === 0));
  assert.ok(arm('late').result.every(r => r.waitAlive && r.atWait === 'unknown' && r.residual === 0));
  assert.equal(arm('early').baseline.eligibleAsNew, false);
  assert.equal(arm('reference').baseline.eligibleAsNew, true);
  assert.equal(arm('earlyFixed').baseline.atFollowup, false);
  assert.equal(arm('noProbe').result[0].settledOverdue, null);
  assert.ok(rows.filter(x => x.name === 'fresh').every(x => x.result[0].residual === 1));
});

test('reject asymmetric source and extra observation inputs for real tools', () => {
  const c = unseal(evidence, 'controls');
  const [a] = JSON.parse(gunzipSync(readFileSync(join(evidence, 'engines.json.gz'))));
  const context = a.meta.context;
  for (const alter of [
    x => { x.context.source.sourceMaps = 'on'; },
    x => { x.context.raw = 'other'; },
    x => { x.evidence = { mode: 'runtime' }; },
    x => { x.inputs[2].phase = 'final'; }
  ]) {
    const memory = structuredClone(a.memory);
    alter(memory);
    assert.throws(() => checkTools(c.trials[0], c.base, { meta: a.meta, memory }, context));
  }
});
