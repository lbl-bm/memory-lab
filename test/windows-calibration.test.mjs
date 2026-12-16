import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validate, verify, workload } from '../windows/protocol.mjs';

const m = JSON.parse(readFileSync(new URL('../windows/standard.json', import.meta.url)));
m.node = process.versions.node;

test('standard matrix rejects invalid controls and budgets', () => {
  validate(m);
  for (const change of [{ gc: 1 }, { repeats: 0 }, { probes: [true, true] }, { steps: ['close'] },
    { memsafe: true }, { mode: 'other' }, { trialBudgetMs: -1 }]) {
    assert.throws(() => validate({ ...m, ...change }));
  }
});

test('a live peer is excluded; missing evidence cannot count as collection', () => {
  const instances = Array.from({ length: 1 + m.warmupCycles + m.cycles }, (_, id) =>
    ({ id, alive: id === 0, ended: id !== 0 }));
  assert.deepEqual(verify({ instances }, m, false, true), []);
  assert.throws(() => verify({ instances }, m, true, true));
  for (const change of [{ alive: undefined }, { alive: true }, { ended: false }, { id: 0 }]) {
    const rows = structuredClone(instances);
    Object.assign(rows[1], change);
    assert.throws(() => verify({ instances: rows }, m, false, true));
  }
  instances[0].alive = false;
  assert.throws(() => verify({ instances }, m, false, true));
});

test('Node adapter repeats immutable samples and finishes even on failure', async () => {
  const log = [];
  const adapter = {
    request(sample) { log.push(sample.n++); },
    begin() { log.push('begin'); },
    finish() { log.push('finish'); },
    observe(policy) { log.push(policy); return 'observed'; },
  };
  const samples = [{ n: 5 }];
  assert.equal(await workload(adapter, { ...m, cycles: 2, warmupCycles: 1 }, samples), 'observed');
  assert.deepEqual(log, [5, 'begin', 5, 5, 'finish', { settleMs: m.settleMs, gc: m.gc }]);
  log.length = 0;
  adapter.request = () => { throw Error('request'); };
  await assert.rejects(workload(adapter, m, samples), /request/);
  assert.deepEqual(log, ['finish']);
});
