import test from 'node:test';
import assert from 'node:assert/strict';
import { installResourceObserver } from '../src/resource-observer.mjs';
import { rankListenerEvidence } from '../src/listener-lifecycle.mjs';
import { sha256 } from '../src/heap-identity.mjs';

// Exercise native EventTarget and the real observer. Only the candidate path
// and ID bridge are logical fixtures. These are not browser measurements.
function exercise(mode) {
  const source = "t.addEventListener('x', f)\nt.removeEventListener('x', f)";
  const filename = 'panel.js', sourceSha256 = sha256(source);
  const sites = ['addEventListener', 'removeEventListener'].map((operation, i) => {
    const start = i ? source.indexOf('\n') + 1 : 0, end = i ? source.length : source.indexOf('\n');
    return { operation, start, end, id: sha256(JSON.stringify([filename, sourceSha256, start, end, operation])).slice(0, 24) };
  });
  const registry = { sites, filename, sourceSha256, skipped: [] };
  const realm = { EventTarget: class extends EventTarget {}, AbortSignal };
  const probe = installResourceObserver({ realm, registry, epochId: 'run' });
  const target = new realm.EventTarget(), owner = { calls: 0 }, callback = () => owner.calls++;
  const controller = new AbortController();
  const add = probe.prepare(sites[0].id, target, 'addEventListener');
  const off = probe.prepare(sites[1].id, target, 'removeEventListener');
  if (mode === 'pre-abort') controller.abort();
  add('x', callback, { once: mode === 'once', signal: controller.signal });
  const claim = { target, type: 'x', callback, capture: false, owner, scopeId: 'view', ownership: mode === 'shared' ? 'shared' : 'exclusive' };
  for (const wrong of [{ capture: true }, { callback() {} }, { target: new realm.EventTarget() }, { type: 'y' }])
    assert.equal(probe.declareListenerOwner({ ...claim, ...wrong }), false);
  assert.equal(probe.declareListenerOwner(claim), mode !== 'pre-abort');
  if (mode === 'duplicate') add('x', callback, { once: true });
  if (mode === 'abort') controller.abort();
  if (mode === 'once') target.dispatchEvent(new Event('x'));
  if (mode === 'off') off('x', callback);
  if (mode === 'mismatch') off('x', callback, { capture: true });
  if (mode !== 'open') probe.endListenerScope('view');
  const lastBackSequence = probe.report().events.length;
  if (mode !== 'quiet') target.dispatchEvent(new Event('x'));
  const observation = probe.report(), record = observation.resources[0];
  const ids = record ? [record.targetId, record.wrapperId, record.callbackId, observation.declarations[0].objectId] : [];
  const lastBackIds = Object.fromEntries(ids.map((key, i) => [key, i + 1]));
  const nodes = ids.map((_, i) => ({ id: i + 1 }));
  const path = { nodes, edges: nodes.slice(1).map((node, i) => ({ source: nodes[i], target: node, type: 'property', nameOrIndex: 'next' })) };
  const groups = [{ name: 'cache', instances: [] }, { name: 'view', instances: [{ nodeId: 4, followup: 'present',
    path: { path }, sourceHints: { coverage: { pathValidated: true } } }] }];
  const e = { schemaVersion: '0.1.0', source, registry, observation, lastBackSequence, lastBackIds,
    followupIds: { ...lastBackIds }, snapshotSha256: ['a', 'b'],
    contract: { authority: 'asserted', expectation: 'release-at-scope-end', statement: 'close ends the view' } };
  const rank = () => rankListenerEvidence(e, 'run', [{ sha256: 'a' }, { phase: 'followup', sha256: 'b' }], groups);
  return { owner, e, path, rank };
}

test('a mismatched remove cannot release the registration, but evidence must still bind the path and checkpoint', () => {
  const { rank, e, owner, path } = exercise('mismatch');
  assert.equal(owner.calls, 1);
  assert.equal(rank().ranking[0].baselineRank, 2);
  path.edges[1].type = 'weak';
  assert.equal(rank().summary.supportedGroups, 0);
  path.edges[1].type = 'property';
  e.followupIds[e.observation.resources[0].wrapperId]++;
  assert.equal(rank().summary.supportedGroups, 0);
  e.snapshotSha256.reverse();
  assert.equal(rank().summary.reason, 'capture-mismatch');
});

test('native release and ambiguous listener lifetimes never gain priority', () => {
  for (const mode of ['pre-abort', 'abort', 'off', 'once', 'shared', 'duplicate', 'open', 'quiet']) {
    const { rank } = exercise(mode), result = rank();
    assert.equal(result.ranking[0].baselineRank, 1, mode);
    if (mode === 'pre-abort') assert.equal(result.listeners.length, 0);
    else assert.equal(result.listeners[0].status, ['abort', 'off', 'once'].includes(mode) ? 'released' : 'unknown', mode);
  }
});
