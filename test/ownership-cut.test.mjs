import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/incoming-oracle.mjs';
import { buildIncomingIndex } from '../src/incoming-index.mjs';
import { querySingleEdge } from '../src/ownership-cut.mjs';

const nodes = ['root', 'WeakMap', 'storage', 'key', 'value', 'resource', 'callback']
  .map((name, i) => ({ id: i + 1, name, type: i === 2 ? 'array' : 'object' }));
const arc = (from, to, name, type = 'property') => ({ from, to, name, type });
const target = [1, 'property', 'registration', 7];
const subscription = [arc(1, 7, 'registration'), arc(7, 6, 'this', 'context')];
function check(edges = [], limits) {
  const graph = buildIncomingIndex(fixture(nodes, [...subscription, ...edges], true));
  return querySingleEdge(graph, [1], 6, target, limits);
}

test('single-edge query preserves the callback when another owner holds it', () => {
  assert.equal(check().result, 'disconnected');
  const other = check([arc(1, 7, 'other')]);
  assert.equal(other.result, 'alternate-path');
  assert.equal(other.conditional.result, 'alternate-without-pairs');
  assert.equal(other.alternate[0][2], 'other');
  assert.equal(check([arc(1, 7, 'registration')]).result, 'unknown');
  assert.equal(check([], { maxEdges: 1 }).conditional.result, 'unknown');
});

const label = '3 / part of key (key @4) -> value (value @5) pair in WeakMap (table @3)';
const cache = [
  arc(1, 2, 'cache'), arc(2, 3, 'table', 'internal'), arc(3, 4, '1', 'weak'),
  arc(3, 5, '2', 'weak'), arc(3, 5, label, 'internal'), arc(4, 5, label, 'internal'),
  arc(5, 4, 'cycle'), arc(5, 6, 'ref')
];

test('a self-sustaining key/value cycle is disconnected only under the conditional bound', () => {
  const raw = check(cache);
  assert.equal(raw.result, 'alternate-path');
  assert.equal(raw.conditional.result, 'disconnected');
  assert.deepEqual(raw.conditional.pairs, [{ key: 4, value: 5, table: 3 }]);
  // A separate application reference to the key keeps the path possible.
  const liveKey = check([...cache, arc(1, 4, 'kept')]);
  assert.equal(liveKey.conditional.result, 'unknown');
});

test('partial, forged or duplicate evidence for a conditional pair never authorizes a disconnection', () => {
  for (const missing of [2, 3, 5]) {
    assert.equal(check(cache.filter((_, i) => i !== missing)).conditional.result, 'unknown');
  }
  assert.equal(check([...cache, cache[5]]).conditional.result, 'unknown');
  const forged = cache.map(e => e.name === label ? { ...e, name: label.replace('@4', '@456') } : e);
  assert.equal(check(forged).conditional.result, 'unknown');
  assert.equal(check([...cache, arc(1, 2, 'fallback')], { maxDepth: 2 }).conditional.result, 'unknown');
});
