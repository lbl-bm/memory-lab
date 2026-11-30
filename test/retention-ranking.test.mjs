import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixture } from './helpers/incoming-oracle.mjs';
import { missingRetentionEvidence, rankRetentionLeads, unknownRetentionRanking } from '../src/retention-ranking.mjs';

const id = 2 ** 40;
const data = (from, to, type = 'property') => ({ from, to, type, name: type === 'element' ? 0 : 'slot' });
const points = ['baseline', 'back', 'back', 'back', 'followup'].map((phase, i) => ({ phase, cycle: Math.min(i, 3) }));

async function run({ upstream = () => 'property', slot = () => 'slot', elementIndex = () => 0,
  finalType = 'property', followup = 'present', measureFollowup = true } = {}) {
  const a = id, holder = id + 1, target = id + 2;
  const measured = measureFollowup ? points : points.slice(0, -1);
  const graphs = measured.map(({ cycle }, i) => {
    const nodes = [{ id: a, name: 'Workspace' }, { id: holder, name: 'Array' }];
    const edges = [{ ...data(a, holder, upstream(i)), name: upstream(i) === 'element' ? 0 : slot(i) }];
    for (let n = 0; n < cycle; n++) {
      nodes.push({ id: target + n, name: 'Item' });
      edges.push({ ...data(holder, target + n, 'element'), name: n + elementIndex(i) });
    }
    return fixture(nodes, edges, i % 2 === 0);
  });
  const ref = (from, to, type) => ({ source: { id: from, type: 'object' }, target: { id: to, type: 'object' }, type, nameOrIndex: type === 'element' ? 0 : 'slot' });
  const path = { declaredRootId: a, edges: [ref(a, holder, finalType), ref(holder, target, 'element')] };
  const instance = { nodeId: target, followup, observedBackCount: 3, path: { path } };
  const selection = { groups: [{ name: 'Item', familyKey: 'opaque', instances: [instance] }], omittedGroupCount: 0, omittedInstanceCount: 0 };
  return rankRetentionLeads(measured, selection, point => graphs[measured.indexOf(point)]);
}

test('rank keeps full-width identities and counts direct object children using snapshot metadata', async () => {
  const result = await run();
  assert.equal(result.ranked[0].nodeId, id + 2);
  assert.deepEqual(result.ranked[0].observations, [false, true, true, true, true]);
  assert.deepEqual(result.ranked[0].occupancy, [0, 1, 2, 3, 3]);
  assert.equal(result.ranked[0].status, 'persistent-retention-lead');
  assert.equal(result.anomalyAssessment.status, 'unknown');
  assert.equal(result.scope.inspectedInstanceCount, 1);
  assert.deepEqual(result.checkpoints, points);
  assert.deepEqual(result.ranked[0].observedPath.checkpoint, { phase: 'back', cycle: 3 });
  assert.equal(result.ranked[0].observedPath.edges[0].nameOrIndex, 'slot');
  assert.equal(result.leakVerdict, 'not-determined');
});

test('a strong final edge cannot promote a weak, internal or shortcut root path', async () => {
  for (const kind of ['weak', 'internal', 'shortcut', 'hidden', 'context']) {
    const result = await run({ finalType: kind });
    assert.equal(result.status, 'unknown');
    assert.equal(result.unranked[0].reason, 'no-supported-strong-path');
    assert.deepEqual(result.ranked, []);
  }
});

test('rechecks every hop across closes and the optional followup', async () => {
  const once = await run({ upstream: i => i === 2 ? 'weak' : 'property' });
  assert.equal(once.unranked[0].reason, 'strong-path-not-repeated');
  assert.equal(once.unranked[0].consecutiveCloses, 1);
  const later = await run({ upstream: i => i === 4 ? 'internal' : 'property' });
  assert.equal(later.unranked[0].reason, 'followup-path-not-observed');
  const released = await run({ followup: 'absent' });
  assert.equal(released.unranked[0].status, 'absent-at-followup');
  assert.deepEqual(released.ranked, []);
});

test('named slots and edge kinds belong to their checkpoint, while element positions can move', async () => {
  for (const input of [
    { slot: i => i === 4 ? 'archive' : 'slot' },
    { upstream: i => i === 4 ? 'element' : 'property' },
  ]) {
    const result = await run(input);
    assert.equal(result.unranked[0].reason, 'followup-path-not-observed');
    assert.deepEqual(result.unranked[0].observations, [false, true, true, true, false]);
    assert.equal(result.unranked[0].observedPath.checkpoint.phase, 'back');
    assert.equal(result.anomalyAssessment.status, 'unknown');
  }
  const shifted = await run({ elementIndex: i => i === 4 ? 1 : 0 });
  assert.deepEqual(shifted.ranked[0].observations, [false, true, true, true, true]);
  const noFollowup = await run({ measureFollowup: false, followup: 'not-measured' });
  assert.equal(noFollowup.ranked.length, 1);
  assert.deepEqual(noFollowup.checkpoints, points.slice(0, -1));
});

test('an unpublished worker sample differs from a known empty inspection', () => {
  const failed = unknownRetentionRanking('worker-no-result');
  assert.equal(failed.scope.inspectedInstanceCount, null);
  assert.equal(failed.scope.omittedGroupCount, null);
  assert.equal(failed.anomalyAssessment.status, 'unknown');
  const rejected = unknownRetentionRanking('inconsistent-capture-epoch', { inspectedInstanceCount: 0 });
  assert.equal(rejected.scope.inspectedInstanceCount, 0);
});

test('requires a continuous series, distinct checkpoints and a declared root', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'retention-input-'));
  const file = join(dir, 'series.json');
  await writeFile(file, '{}');
  t.after(async () => { await unlink(file); await rmdir(dir); });
  const series = { identity: { kind: 'same-isolate', asserted: true, epochId: 'a', statement: 'one VM' },
    rootIds: [9], points: points.map(p => ({ ...p, path: file })) };
  assert.equal(await missingRetentionEvidence(series, file), 'reused-checkpoint');
  assert.equal(await missingRetentionEvidence({ ...series, points: series.points.slice(0, 3) }, file), 'insufficient-close-checkpoints');
  assert.equal(await missingRetentionEvidence({ ...series, rootIds: [] }, file), 'no-declared-root');
  assert.equal(await missingRetentionEvidence({ ...series, identity: { asserted: false } }, file), 'same-isolate-not-established');
  assert.equal(await missingRetentionEvidence({ ...series, identity: { ...series.identity, epochId: undefined } }, file), 'capture-epoch-not-established');
  const mixed = series.points.map((p, i) => ({ ...p, epochId: i === 2 ? 'b' : 'a' }));
  assert.equal(await missingRetentionEvidence({ ...series, points: mixed }, file), 'inconsistent-capture-epoch');
});

test('one new single-child wrapper represents a growing parent without promoting every sibling', async () => {
  const chain = (from, to, type, nameOrIndex) => ({ source: { id: from, type: 'object' }, target: { id: to, type: 'object' }, type, nameOrIndex });
  for (const extra of [false, true]) {
    const heaps = points.map(({ cycle }) => {
      const nodes = [{ id: 1, name: 'root' }, { id: 2, name: 'list' }], edges = [{ ...data(1, 2), name: 'items' }];
      for (let n = 1; n <= cycle; n++) {
        nodes.push({ id: 10 + n, name: 'wrapper' }, { id: 20 + n, name: 'child' });
        edges.push({ ...data(2, 10 + n, 'element'), name: n - 1 }, { ...data(10 + n, 20 + n), name: 'value' });
        if (extra) { nodes.push({ id: 30 + n, name: 'other' }); edges.push({ ...data(10 + n, 30 + n), name: 'second' }); }
      }
      return fixture(nodes, edges);
    });
    const instances = [1, 2].map(n => ({ nodeId: 20 + n, followup: 'present', observedBackCount: 4 - n,
      path: { path: { declaredRootId: 1, edges: [chain(1, 2, 'property', 'items'),
        chain(2, 10 + n, 'element', n - 1), chain(10 + n, 20 + n, 'property', 'value')] } } }));
    const selection = { groups: [{ name: 'arbitrary', instances }], omittedGroupCount: 0, omittedInstanceCount: 0 };
    const result = await rankRetentionLeads(points, selection, point => heaps[points.indexOf(point)]);
    assert.equal(result.ranked.length, extra ? 0 : 1);
    if (!extra) {
      assert.equal(result.ranked[0].nodeId, 21);
      assert.equal(result.ranked[0].holderId, 11);
      assert.equal(result.ranked[0].growthHolderId, 2);
      assert.deepEqual(result.ranked[0].growthOccupancy, [0, 1, 2, 3, 3]);
      assert.deepEqual(result.ranked[0].occupancy, [null, 1, 1, 1, 1]);
      assert.equal(result.unranked[0].reason, 'nested-representative-limit');
    }
    assert.equal(result.anomalyAssessment.status, 'unknown');
  }
});
