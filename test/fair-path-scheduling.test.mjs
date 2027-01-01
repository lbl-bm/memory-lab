import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/incoming-oracle.mjs';
import { buildIncomingIndex } from '../src/incoming-index.mjs';
import { searchCandidatePathsWithFallback } from '../src/candidate-paths.mjs';

test('a partial round is stable across permutations and decodes only paid slots', () => {
  const ids = [2**40+3, 5, 2**40+1];
  const nodes = [1, ...ids, 9].map(id => ({ id, name: 'node' }));
  const edges = ids.flatMap(to => Array.from({length: 9}, (_,i) => ({from:9,to,type:'weak',name:'ref'+i})));
  edges.unshift({from:1,to:9,type:'weak',name:'noise'});
  const heap = fixture(nodes, edges), index = buildIncomingIndex(heap);
  for (const order of [ids, ids.slice().reverse(), [...ids.slice(1),ids[0]]]) {
    for (const cap of [0, 1, 2, 3, 8]) {
      const visits = [], opens = new Map();
      const counted = {...index, *incomingEdges(id) {
        opens.set(id, (opens.get(id) ?? 0) + 1);
        for (const edge of index.incomingEdges(id)) { visits.push(id); yield edge; }
      }};
      const result = searchCandidatePathsWithFallback(heap, counted, order, [1], {maxEdges: cap});
      assert.deepEqual([...result.results.keys()], order);
      assert.equal(visits.length, result.fallback.examinedEdges);
      assert.ok(result.forward.examinedEdges + visits.length <= cap);
      const sorted = ids.slice().sort((a,b)=>a-b);
      assert.deepEqual(visits, Array.from({length: visits.length}, (_,i)=>sorted[i % sorted.length]));
      assert.ok([...opens.values()].every(n => n === 1));
      for (const row of result.results.values()) { assert.equal(row.path, null); assert.equal(row.witnessPath, undefined); }
    }
  }
});

test('disconnected and weak-only targets stay unresolved as strong evidence', () => {
  const heap = fixture([1,2,3].map(id => ({id,name:'node'})), [{from:1,to:2,type:'weak',name:'ref'}]);
  const index = buildIncomingIndex(heap);
  for (const ids of [[2,3],[3,2]]) {
    const full = searchCandidatePathsWithFallback(heap,index,ids,[1],{maxEdges:100});
    assert.ok([...full.results.values()].every(r=>r.outcome === 'no-path-under-policy' && !r.path && !r.witnessPath));
    const empty = searchCandidatePathsWithFallback(heap,index,ids,[1],{maxEdges:0});
    assert.ok([...empty.results.values()].every(r=>r.outcome === 'incomplete' && !r.path && !r.witnessPath));
  }
  assert.throws(()=>searchCandidatePathsWithFallback(heap,index,[2],[1],{maxEdges:-1}),/Invalid batch path limit/);
  assert.throws(()=>searchCandidatePathsWithFallback(heap,index,[99],[1],{maxEdges:30}),/absent/);
});

test('a small shared budget reaches a direct owner even when a busy target is listed first', () => {
  const heap = fixture([1,2,3,4].map(id => ({id,name:'node'})), [
    {from:1,to:4,type:'weak',name:'noise'},
    {from:1,to:3,type:'property',name:'direct'},
    ...Array.from({length:8}, (_,i) => ({from:4,to:2,type:'weak',name:'busy'+i}))
  ]);
  const index = buildIncomingIndex(heap);
  for (const targets of [[2,3],[3,2]]) {
    const result = searchCandidatePathsWithFallback(heap,index,targets,[1],{maxEdges:4});
    assert.deepEqual([...result.results.keys()], targets);
    assert.equal(result.results.get(2).outcome, 'incomplete');
    assert.equal(result.results.get(3).outcome, 'path-found');
    assert.deepEqual(result.results.get(3).path.nodes.map(n => n.id), [1,3]);
    assert.equal(result.stats.examinedEdges, 4);
  }
});
