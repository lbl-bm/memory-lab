import test from 'node:test';
import assert from 'node:assert/strict';
import { checkListenerInventory, observeListenerReceivers } from '../src/listener-witness.mjs';

const profile = { product: 'Chrome/158.0.8127.37', jsVersion: '15.8.62.31', revision: '@b8c2be851f62f6a394ec57955d7f31335d7cb6d4' };
const entries = [{ type: 'click', capture: false, handlerId: 3 }];
const roots = [{ rootId: 1, backendNodeId: 11, entries }];
const identity = { epochId: 'epoch' }, points = [{ phase: 'back', cycle: 1 }];
const inventory = () => ({ version: 1, authority: 'caller-collected-cdp', profile, epochId: 'epoch',
  checkpoints: [{ ...points[0], snapshotSha256: 'a'.repeat(64), before: structuredClone(roots), after: structuredClone(roots) }] });

test('registration inventory requires a measured profile, phase, epoch and stable complete brackets', () => {
  assert.equal(checkListenerInventory(inventory(), identity, [1], points), null);
  for (const mutate of [i => { i.profile = { ...profile, jsVersion: 'different' }; }, i => { i.epochId = 'other'; },
    i => { i.checkpoints[0].cycle = 2; }, i => { i.checkpoints[0].after[0].entries = []; },
    i => { i.checkpoints[0].before[0].rootId = 9; }, i => { i.checkpoints[0].snapshotSha256 = ''; },
    i => { const p = i.checkpoints[0]; p.before[0].entries.push(p.before[0].entries[0]); p.after = p.before; }]) {
    const i = inventory(); mutate(i);
    assert.ok(checkListenerInventory(i, identity, [1], points));
  }
});

function graph({ lexical = false, fnType = 'internal', field, contextType = 'context', contextName = 'this',
  contextShape = 'system / Context / scope @87', duplicate = false } = {}) {
  const strings = ['HTMLDocument', lexical ? 'callback' : 'native_bind', contextShape, 'Receiver',
    field ?? (lexical ? 'context' : 'bound_this'), contextName];
  const types = ['native', 'closure', 'object'], edgeTypes = ['internal', 'context', 'weak', 'shortcut', 'property', 'element', 'hidden'];
  const nodes = [0, 0, 1, 0, 1, 1, 3, duplicate ? 2 : 1, 2, 2, 5, lexical ? 1 : 0, 2, 3, 7, 0];
  const first = [edgeTypes.indexOf(fnType), 4, lexical ? 8 : 12];
  return { snapshot: { meta: { node_fields: ['type','name','id','edge_count'], node_types: [types],
    edge_fields: ['type','name_or_index','to_node'], edge_types: [edgeTypes] } }, strings, nodes,
    edges: [...first, ...(duplicate ? first : []), ...(lexical ? [edgeTypes.indexOf(contextType), 5, 12] : [])] };
}
test('only a registered original with an exact receiver suffix is accepted', () => {
  const count = (g, r = roots) => observeListenerReceivers(g, r, new Set([7])).witnesses.size;
  assert.equal(count(graph()), 1);
  assert.equal(count(graph({lexical: true})), 1);
  for (const fnType of ['weak','shortcut','property','element','hidden','context']) assert.equal(count(graph({fnType})), 0);
  for (const field of ['bound_function','bindings','previous','anything']) assert.equal(count(graph({field})), 0);
  assert.equal(count(graph({ duplicate: true })), 0);
  for (const change of [{contextType:'internal'}, {contextType:'weak'}, {contextName:'other'}, {contextShape:'Object'}]) {
    assert.equal(count(graph({lexical:true, ...change})), 0);
  }
  assert.equal(count(graph(), [{ ...roots[0], entries: [] }]), 0);
  const missing = [{ ...roots[0], entries: [{...entries[0], handlerId: 99}] }];
  assert.equal(observeListenerReceivers(graph(), missing, new Set([7])).reason, 'registered-original-missing-from-heap');
});
