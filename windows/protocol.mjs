import assert from 'node:assert/strict';

export function validate(m) {
  assert.equal(m.mode, 'Standard');
  assert.equal(m.memsafe, false);
  assert.equal(m.scenario, 'editor-v1');
  assert.equal(m.node, process.versions.node);
  assert.match(m.chrome, /^\d+\.\d+\.\d+\.\d+$/);
  assert.match(m.outRoot, /\S/);
  assert.ok(Array.isArray(m.steps) && m.steps.length >= 3 && m.steps.length <= 12);
  assert.equal(m.steps[0], 'open');
  assert.equal(m.steps.at(-1), 'close');
  assert.ok(m.steps.slice(1, -1).every(step => step === 'edit'));
  assert.ok(Array.isArray(m.probes) && [1, 2].includes(m.probes.length));
  if (m.probes.length === 2) assert.deepEqual(m.probes, [false, true]);
  else assert.equal(typeof m.probes[0], 'boolean');
  for (const [key, min, max] of [
    ['gc', 2, 10], ['repeats', 1, 20], ['actionTimeoutMs', 1, 60000], ['trialBudgetMs', 1, 600000],
  ]) assert.ok(Number.isInteger(m[key]) && m[key] >= min && m[key] <= max, key);
}

// Calibration answer key. Never used by the observer or by the business fixture.
export function verify(facts, m, probe, cleanup) {
  const rows = facts.instances;
  assert.equal(rows.length, 1 + m.warmupCycles + m.cycles);
  if (probe) {
    assert.ok(facts.coverage.completeWithinScope);
    for (const key of ['objectId', 'resource']) {
      assert.ok(rows.every(row => row[key]));
      assert.equal(new Set(rows.map(row => row[key])).size, rows.length);
    }
  }
  for (const [id, row] of rows.entries()) {
    assert.equal(row.id, id);
    assert.equal(row.ended, id !== 0);
    assert.equal(row.alive, !row.ended || !cleanup, 'unexpected liveness for generation ' + id);
    if (probe) {
      assert.ok(row.target && row.target === rows[0].target);
      assert.equal(row.site, 'addEventListener');
      assert.match(row.registeredAt, /^editor\.mjs:\d+:\d+$/);
      if (row.ended && cleanup) assert.match(row.removedAt, /^editor\.mjs:\d+:\d+$/);
      else assert.equal(row.removedAt, undefined);
      assert.equal(row.registration, row.ended && cleanup ? 'released' : 'active');
    }
  }
  return rows.filter(row => row.ended && row.alive).map(row => row.id);
}

// Node/SSR adapters own their resources and must return serializable facts.
export async function workload(adapter, { warmupCycles, cycles, settleMs, gc }, samples) {
  assert.ok(samples.length);
  const replay = async () => {
    for (const sample of samples) await adapter.request(structuredClone(sample));
  };
  try {
    for (let i = 0; i < warmupCycles; i++) await replay();
    await adapter.begin();
    for (let i = 0; i < cycles; i++) await replay();
  } finally {
    await adapter.finish();
  }
  return adapter.observe({ settleMs, gc });
}
