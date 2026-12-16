// Replay the gates on local receipts. Emit only small, pseudonymous facts.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { hash } from '../../src/config.mjs';
import { assessOwnership, projection } from '../../src/ownership-report.mjs';
import { checkChain } from '../decision/vscode-addon/evaluator/check-chain.mjs';

const read = file => JSON.parse(readFileSync(file));
const key = read(new URL('../decision/vscode-addon/evaluator/key.json', import.meta.url)).cases.find(c => c.id === 'VS02');
const [baseline, measured, after, output] = process.argv.slice(2);
const receipts = [baseline, measured, after].map(read);
const sides = ['before','fixed'];
const median = a => [...a].sort((x,y) => x - y)[1];
const range = a => [Math.min(...a), Math.max(...a)];
function assertAbstains(trial) {
  const { label, write, callback } = trial.review.targets[0];
  for (const fault of ['write', 'callback', 'source', 'identity', 'membership', 'end']) {
    const t = structuredClone(trial);
    const target = t.journal.rows.find(r => r.label === label);
    const parent = target.links.find(l => l.seq === write), sub = target.links.find(l => l.seq === callback);
    if (fault === 'write') target.links = target.links.filter(l => l !== parent);
    if (fault === 'callback') target.links = target.links.filter(l => l !== sub);
    if (fault === 'source') delete t.sources[parent.site];
    if (fault === 'identity') sub.ids.parent = 'different';
    if (fault === 'membership') {
      if (t.side === 'before') sub.after = 'changed';
      else sub.ends.token.slot = 'present';
    }
    if (fault === 'end') delete parent.ends.parent;
    t.evidence = assessOwnership(t.journal, t.sources, t.lifecycle);
    assert.equal(checkChain(t, key.source).status, 'insufficient-evidence', fault);
  }
}
const stages = (r, layer, pattern = /.*/) => Object.entries(r.counts).filter(([p]) => pattern.test(p))
  .flatMap(([, table]) => Object.values(table[layer] ?? {}));
const total = (r, layer, field, pattern) => stages(r, layer, pattern).reduce((s, v) => s + v[field], 0);
const receipt = (r, i) => {
  const file = [baseline, measured, after][i], c = r.cases.find(c => c.id === 'VS02');
  assert.deepEqual(r.policy, receipts[0].policy);
  assert.deepEqual(r.runtime, receipts[0].runtime);
  assert.deepEqual(r.manifest, receipts[0].manifest);
  assert.ok(c.parentVerified && c.parity && c.trials.length === 12);
  assert.equal(new Set(c.trials.map(t => t.isolate)).size, 12);
  const ms = {}, buildMs = {}, probeBuildMs = {};
  for (const side of sides) {
    assert.equal(c.builds[side].sha, key[side]);
    assert.deepEqual(c.builds[side].hashes, receipts[0].cases.find(c => c.id === 'VS02').builds[side].hashes);
    buildMs[side] = c.builds[side].ms;
    if (c.instrumented) probeBuildMs[side] = c.instrumented[side].ms;
    for (const mode of ['off','on']) {
      const trials = c.trials.filter(t => t.side === side && t.probe === (mode === 'on'));
      assert.deepEqual(trials.map(t => t.repeat), [1,2,3]);
      for (const t of trials) {
        assert.ok(t.completed && t.actions && t.sibling && !t.pageErrors && !t.missing.length && t.ms <= r.manifest.budget.armMs);
        assert.deepEqual(t.live, side === 'before' ? [1,2,3,4,5] : [1]);
        assert.deepEqual(t.cycles.map(c => c.ids), [[1,2],[1,3],[1,4],[1,5]]);
        assert.deepEqual(t.cycles, receipts[0].cases.find(c => c.id === 'VS02').trials.find(b => b.side === side).cycles);
        if (i === 2) assert.equal(t.reopened, 1);
      }
      const values = trials.map(t => t.ms);
      ms[side + '-' + mode] = { values, median: median(values) };
    }
  }
  const on = c.trials.filter(t => t.probe);
  const summary = { receipt: basename(dirname(file)), sha256: hash(readFileSync(file)), head: r.head,
    startedUTC: r.started, finishedUTC: r.updated, buildMs, probeBuildMs, ms,
    nativeEventDrops: range(on.map(t => t.coverage.dropped)) };
  if (i > 0) {
    summary.native = {};
    for (const [stage, re] of [['throughWarmup', /^(setup|warmup)$/], ['measured', /^return-/], ['wholeSession', /.*/]]) {
      summary.native[stage] = {};
      for (const layer of ['calls','resources','events','objects']) {
        summary.native[stage][layer] = Object.fromEntries(['received','kept','dropped'].map(field =>
          [field, range(on.map(t => total(t, layer, field, re)))]));
      }
    }
  }
  if (i === 1) {
    for (const t of on) {
      assert.equal(total(t, 'events', 'kept', /^(setup|warmup)$/), 2048);
      assert.equal(total(t, 'resources', 'kept', /^(setup|warmup)$/), 512);
      assert.equal(t.exported.events + t.exported.resources + t.exported.objects, 0);
    }
  }
  if (i === 2) {
    assert.equal(c.evidenceGate, true);
    summary.sessions = on.map(t => {
      assert.deepEqual(projection(t.counts, t.report, t.journal), t.projection);
      // Compare the serialized projection. Optional absent fields are omitted on disk.
      assert.deepEqual(JSON.parse(JSON.stringify(assessOwnership(t.journal, t.sources, t.lifecycle))), t.evidence);
      assert.deepEqual(checkChain(t, key.source), t.review);
      assert.equal(t.review.status, 'verified');
      assertAbstains(t);
      const details = t.review.targets.map(({ label, write, callback }) => {
        const item = t.journal.rows.find(r => r.label === label);
        const origin = item.links.find(l => l.seq === write), held = item.links.find(l => l.seq === callback);
        return { label, write, callback, after: [origin.after, held.after], cleanupSlot: held.ends.token?.slot ?? null };
      });
      return { side: t.side, repeat: t.repeat, live: t.live, reopened: t.reopened,
        budget: t.projection.used, writeTraffic: { received: total(t,'writes','received'),
          evicted: total(t,'writes','dropped'), kept: t.projection.totals.writes.received,
          exported: t.projection.totals.writes.kept }, details };
    });
    summary.sites = Object.fromEntries(sides.map(side => [side, Object.values(on.find(t => t.side === side).sources)
      .map(({ file, line, column, symbol, access }) => ({ file, line, column, symbol, access }))]));
  }
  return summary;
};
const [before, meter, final] = receipts.map(receipt);
const result = { scope: 'Known VS02 calibration. No blind score. Ranges span six probe-on sessions.',
  runtime: receipts[0].runtime, versions: { before: key.before, fixed: key.fixed },
  before, meter, final };
if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ before: before.ms, after: final.ms, measuredDrops: meter.nativeEventDrops,
  verified: final.sessions.length, newDrops: final.nativeEventDrops }));
