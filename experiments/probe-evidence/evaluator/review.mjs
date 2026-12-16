// Post-seal grading only. No evaluator imports in the independent action script.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { hash } from '../../../src/config.mjs';
import { projection, assessOwnership } from '../../../src/ownership-report.mjs';
import { verifyProbe } from './verify.mjs';

const key = JSON.parse(readFileSync(new URL('key.json', import.meta.url)));
const [directory, output] = process.argv.slice(2);
const driver = resolve(directory);
const scriptSha = '679ac40bb5218b9f7c67e9c469c6cba4ae20bd94c2402745579fa1d319a9c629';
const { node, pnpm, chrome, mode } = JSON.parse(readFileSync(new URL('../../../windows/standard.json', import.meta.url)));
const runtime = { node, pnpm, chrome, mode, memsafe: false };
assert.equal(hash(readFileSync(new URL('../editor-trial.mjs', import.meta.url))), scriptSha);
verifyProbe();
verifyProbe(driver);
const phases = ['warmup', 'return-1', 'return-2', 'return-3'];
let canonical;
function review(side) {
  const dir = join(driver, side);
  const sums = readFileSync(join(dir, 'SHA256SUMS'), 'utf8');
  const digests = Object.fromEntries(sums.trim().split('\n').map(line => {
    const [sha, name] = line.trim().split('  ');
    assert.ok(name === '../editor-trial.mjs' || /^[\w-]+\.json$/.test(name));
    assert.equal(hash(readFileSync(join(dir, name))), sha, name);
    return [name, sha];
  }));
  const load = name => {
    assert.ok(digests[name + '.json']);
    return JSON.parse(readFileSync(join(dir, name + '.json')));
  };
  const config = load('frozen');
  assert.equal(config.scriptSha, scriptSha);
  assert.equal(config.node, 'v' + runtime.node);
  assert.deepEqual(config.order, ['off-1','off-2','off-3','on-1','on-2','on-3']);
  assert.deepEqual(config.phases, phases);
  assert.deepEqual([config.uiTimeout, config.sessionTimeout, config.settleMs, config.followupDelayMs], [10000,120000,250,1000]);
  for (const [name, digest] of Object.entries(config.tools)) assert.equal(hash(readFileSync(join(driver, name))), digest);
  const controls = {};
  const sessions = config.order.map(name => {
    const r = load(name), m = r.measurement;
    assert.equal(r.name, name);
    assert.equal(r.probe, name.startsWith('on-'));
    assert.equal(r.scriptSha, scriptSha);
    assert.equal(r.browser.version, runtime.chrome);
    assert.equal(r.version, config.version);
    assert.ok(r.browser.chromiumSandbox && r.browser.fresh && r.status === 'completed' && r.elapsedMs <= 120000);
    assert.deepEqual([r.pageErrors, r.consoleErrors, r.blocked], [[],[],[]]);
    assert.deepEqual(r.samples.map(s => s.phase), [...phases, 'followup']);
    assert.ok(r.samples.every(s => s.forcedGC));
    assert.deepEqual(r.rounds.map(s => s.phase), phases);
    assert.equal(r.reopen.phase, 'reopen');
    for (const turn of [...r.rounds, r.reopen]) {
      assert.ok(turn.returned.peerLive && turn.returned.lastClose.destroyed && turn.returned.lastClose.detached);
      assert.ok([turn.tempEdit, turn.peerEdit, turn.restored].every(e => e.editorFocused && e.modelAndCellMatched));
    }
    const behavior = [r.bundles['/host.js'], r.rounds, r.reopen];
    canonical ??= behavior;
    assert.deepEqual(behavior, canonical);
    const facts = m.facts.map(({ objectId, ...f }) => f);
    if (!r.probe) controls[name.slice(-1)] = facts;
    else assert.deepEqual(facts, controls[name.slice(-1)], 'probe changed identities or outcomes');
    const retired = facts.filter(f => f.role === 'retired');
    const live = facts.filter(f => f.role === 'companion');
    assert.ok(retired.length && retired.every(f => f.ended) && live.length && live.every(f => !f.ended && f.alive));
    const result = { name, ms: r.elapsedMs, retired: retired.length, remaining: retired.filter(f => f.alive).length,
      gridAlive: retired.filter(f => f.label.endsWith('.grid') && f.alive).length,
      managerAlive: retired.filter(f => f.label.endsWith('.themeManager') && f.alive).length, live: live.length };
    if (r.probe) {
      const v = load(name + '-verification'), p = load(name + '-prediction');
      assert.deepEqual(projection(m.counts, m.report, m.journal), v.budget);
      assert.deepEqual(JSON.parse(JSON.stringify(assessOwnership(m.journal, v.sources, m.facts))), p);
      assert.equal(m.journal.at, 'followup');
      assert.ok(!p.top.some(c => c.instances.some(i => live.some(f => f.label === i.label))));
      result.probe = { budget: v.budget.used, top: p.top, prediction: digests[name + '-prediction.json'],
        insufficient: p.outcomes.filter(o => o.status === 'insufficient-evidence').length,
        nativeDrops: m.report.coverage.dropped, unsupported: m.report.coverage.unsupported,
        subscription: phases.slice(1).map(phase => {
          const table = m.counts[phase];
          return [table.writeCalls?.subscription?.received ?? 0, table.writes?.subscription?.kept ?? 0,
            table.unverified?.subscription?.dropped ?? 0];
        }) };
    }
    return result;
  });
  return { revision: key[side].revision, version: config.version, startedUTC: config.at, manifestSha256: hash(sums), sessions };
}
const before = review('before'), fixed = review('fixed');
const reproduced = before.sessions.every(s => s.gridAlive === 3 && s.managerAlive === 3);
const release = fixed.sessions.every(s => !s.remaining);
const noPredictions = before.sessions.filter(s => s.probe).every(s => s.probe.top.length === 0);
const status = !reproduced ? 'untested' : noPredictions ? 'miss' : 'requires-independent-edge-review';
const summary = { case: key.case, scriptSha, probe: key.probe, runtime, reproduced, release, status,
  policy: { sessionsPerMode: 3, phases, sample: 'two 250 ms waits, each followed by GC', followupMs: 1000,
    uiTimeoutMs: 10000, sessionTimeoutMs: 120000, maxResources: 512, maxEvents: 2048, maxIdentities: 4096 },
  hits: status === 'miss' ? 0 : null, required: '2/3', subscriptionColumns: ['received', 'retained', 'unverified'],
  before, fixed };
if (output) writeFileSync(output, JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ reproduced, release, status, hits: summary.hits, sameActions: true, parity: true }));
