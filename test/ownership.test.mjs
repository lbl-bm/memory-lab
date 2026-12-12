import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fixture } from './helpers/incoming-oracle.mjs';
import { sha256 } from '../src/heap-identity.mjs';
import { analyzeCandidateSeries } from '../src/candidates.mjs';

const phases = ['baseline', 'back', 'back', 'back', 'followup'];
async function exercise(t, make, alter = () => {}) {
  const dir = await mkdtemp(join(tmpdir(), 'ml-boundaries-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const points = [], checkpoints = [];
  for (const [i, phase] of phases.entries()) {
    const cycle = Math.min(i, 3), { nodes, edges, ...metadata } = make(cycle, phase);
    const raw = JSON.stringify(fixture(nodes, edges, i % 2 === 0)), path = join(dir, String(i) + '.heapsnapshot');
    points.push({ phase, cycle, path });
    checkpoints.push({ phase, cycle, sha256: sha256(raw), ...metadata });
    await writeFile(path, raw);
  }
  const series = join(dir, 'series.json'), evidence = join(dir, 'evidence.json');
  const data = { schemaVersion: '0.1.0', epochId: 'e', authority: 'asserted', statement: 'Release at close', checkpoints };
  data.adapter = make === properties ? 'persistent-properties' : 'lib0-subscriptions';
  alter(data);
  await writeFile(series, JSON.stringify({ schemaVersion: '0.1.0', identity: { kind: 'same-isolate', asserted: true,
    epochId: 'e', statement: 'Test IDs' }, points, rootIds: [1] }));
  await writeFile(evidence, JSON.stringify(data));
  const result = await analyzeCandidateSeries(series, null, evidence);
  return result.ownership;
}

function subscriptions(cycle, phase) {
  const nodes = ['root', 'Map', 'internal', 'Set', 'internal'].map((name, i) => ({ name, id: i + 1 }));
  const edges = ['_observers', 'table', '7', 'table'].map((name, i) =>
    ({ from: i + 1, to: i + 2, type: i ? 'internal' : 'property', name }));
  const scopes = [], registrations = [];
  for (let k = 1; k <= cycle; k++) {
    const id = 10 * k;
    nodes.push({ id, type: 'closure', name: 'anonymous' }, { id: id + 1, name: 'frame' }, { id: id + 2, name: 'Opaque' });
    edges.push({ from: 5, to: id, type: 'internal', name: String(k) },
      { from: id, to: id + 1, type: 'internal', name: 'context' },
      { from: id + 1, to: id + 2, type: 'context', name: 'this' });
    scopes.push({ id: 's' + k, start: id, release: k === 2 ? 'shared' : 'at-end', end: k === 2 ? null : id + 2 });
    registrations.push({ scope: 's' + k, id: k, event: 'arbitrary', added: id + 1, removed: null, callback: id,
      set: 4, active: true, ambiguous: false });
  }
  return { nodes, edges, observation: { holder: 1, sequence: 40, scopes, registrations } };
}

test('same class, same event and same lifetime do not transfer ownership to the shared object', async t => {
  const result = await exercise(t, subscriptions);
  assert.deepEqual(result.findings[0].rows.map(r => r.back.nodeId), [12, 32]);
  assert.equal(result.counts.shared, 1);
  assert.equal(result.firstEvidence.reviewTeardown, null);
});

test('late release, missing edges, ambiguity and mixed captures cannot support a repeated boundary', async t => {
  for (const mutate of [
    e => { e.checkpoints.at(-1).observation.registrations[0].active = false; },
    e => { e.checkpoints.at(-1).observation.scopes[0].end = null; },
    e => { e.checkpoints.at(-1).sha256 = 'stale'; },
    e => { e.checkpoints.at(-2).observation.registrations[0].ambiguous = true; },
    e => { e.authority = 'inferred'; },
  ]) assert.equal((await exercise(t, subscriptions, mutate)).findings.length, 0);
  const weakened = (cycle, phase) => {
    const data = subscriptions(cycle, phase);
    if (phase === 'followup') data.edges.find(edge => edge.to === 12).type = 'weak';
    return data;
  };
  assert.equal((await exercise(t, weakened)).findings.length, 0);
});

function properties(cycle) {
  const node = 100 + cycle;
  return { nodes: [{ id: 1, name: 'root' }, { id: node, name: 'Object' }],
    edges: [{ from: 1, to: node, type: 'property', name: 'latest' }], sequence: 20,
    slots: cycle ? [{ scope: 'e' + cycle, holder: 1, key: 'latest', node, added: 2 * cycle, end: 2 * cycle + 1,
      release: 'at-end', removed: null }] : [] };
}

test('a replacing property can have evidence even with zero growth or repeated surviving identities', async t => {
  const result = await exercise(t, properties);
  assert.equal(result.firstEvidence.property, 'latest');
  assert.equal(result.firstEvidence.baselineRank, null);
  assert.equal(result.firstEvidence.closedScopes, 3);
  for (const change of [{ key: 'absent' }, { node: 100 }, { end: null }, { release: 'shared' }]) {
    const edited = await exercise(t, properties, e => Object.assign(e.checkpoints.at(-1).slots[0], change));
    assert.equal(edited.firstEvidence, null);
  }
  for (const change of [
    e => { e.checkpoints.at(-1).sequence--; },
    e => { e.checkpoints.at(-1).slots.push(null); },
    e => { const rows = e.checkpoints.at(-1).slots; rows.push({ ...rows[0] }); }
  ]) assert.equal((await exercise(t, properties, change)).firstEvidence, null);
});
