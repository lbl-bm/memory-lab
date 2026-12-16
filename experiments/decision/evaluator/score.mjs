import assert from 'node:assert/strict';
import { join } from 'node:path';
import { read } from '../../../src/experiment/io.mjs';
import { digest } from '../../../src/experiment/protocol.mjs';
import { buildIncomingIndex } from '../../../src/incoming-index.mjs';
import { heapFile, manifest, trackContext, assertPaired } from '../protocol.mjs';

// Read only after outputs have been sealed. No names or predicates sent to a tool.
function checkEdge(path, slot, victim) {
  const graph = buildIncomingIndex(read(path));
  if (victim) graph.describeNode(victim);
  graph.describeNode(slot.holder);
  const edges = [...graph.incomingEdges(slot.node)];
  assert.ok(edges.some(e=>e.source.id===slot.holder && e.type==='property' && e.nameOrIndex===slot.key));
  return [slot.holder,digest(slot.key),slot.node];
}

export function observe(dir,epoch) {
  const get = f=>read(join(dir,f+'.json'));
  const oracle = get('oracle'), bare = get('without-probe'), ledger = get('owners');
  assert.equal(ledger.epochId,epoch);
  const truth = rows=>rows.map(r=>[r.link,r.extension,r.element]);
  const summary = o=>({version:o.core, atReturns:o.returns.map(truth), after:truth(o.followup),
    wait:truth(o.sham), replaced:truth(o.replaced), peer:o.peerEditable, next:o.replacementEditable});
  const behavior = summary(oracle);
  const retained = oracle.followup.filter(r=>r.extension);
  assert.ok(retained.length<=1);
  const receiver = retained[0]?.id ?? null, victim = retained[0]?.elementId ?? null;
  const shared = [], target = [];
  for (const stage of ledger.checkpoints.slice(-2)) {
    const heap = heapFile(dir,stage);
    const peer = stage.slots.find(s=>s.scope==='persistent');
    shared.push(checkEdge(heap,peer));
    const focus = stage.slots.find(s=>s.scope==='view-3');
    assert.ok(focus.end && focus.key==='child');
    assert.equal(focus.node,receiver);
    if (receiver) target.push(checkEdge(heap,focus,victim));
    else assert.ok(focus.removed);
  }
  assert.deepEqual(shared[0],shared[1]);
  assert.deepEqual(target[0],target[1]);
  const last = ledger.checkpoints.at(-1).slots.find(s=>s.scope==='view-3');
  return {epoch, behavior, probeParity:digest(behavior)===digest(summary(bare)),
    receiver, victim, edge:target[0] ?? null, shared:shared[0],
    write:last.frames[0].match(/@tiptap\/core\/src\/[^)]+/)?.[0] ?? null,
    release:last.releaseFrames?.[0]?.match(/@tiptap\/core\/src\/[^)]+/)?.[0] ?? null};
}

// Interleave ranks across the post-close slices. Empty is an observed abstention.
export function rank(calls) {
  const unique = new Map();
  for (let i=0;i<manifest.budget.diagnosticEndpoints;i++) {
    for (const c of calls) {
      const p = c.paths[i];
      if (p && !unique.has(p.id)) unique.set(p.id,p);
      if (unique.size===manifest.budget.diagnosticEndpoints) return [...unique.values()];
    }
  }
  return [...unique.values()];
}

export function scoreAttempt(a,key) {
  const row = {arm:a.job.arm,mode:a.job.mode,status:a.status,reason:a.job.unsupported ?? a.reason ?? null,
    detection:null, source:'unsupported', repair:'unrun', falseAccusation:null,
    timeMs:null, reportBytes:null, inputBytes:null, calls:null, agents:null};
  if (a.status!=='recorded') return row;
  const paths = rank(a.calls);
  const first = test=>{
    const n=paths.findIndex(test);
    return n<0 ? null : n+1;
  };
  const sum = k=>a.calls.reduce((n,c)=>n+c[k],0);
  const direct = first(p=>p.id===key.receiver);
  row.status = paths.length ? 'reported' : 'abstain';
  row.detection = {endpoints:paths.length, direct, top3:key.receiver===null ? null : direct!==null && direct<=manifest.budget.topK,
    incidental:first(p=>p.links.some(e=>e[0]===key.receiver)),
    edge:first(p=>p.links.some(e=>digest(e)===digest(key.edge))),
    siblingDirect:first(p=>p.id===key.shared[2]),
    truncated:a.calls.some(c=>c.sampled || c.paths.length<c.reported || ['incomplete','limited'].includes(c.completion)) ||
      new Set(a.calls.flatMap(c=>c.paths.map(p=>p.id))).size>paths.length };
  return {...row,timeMs:sum('elapsedMs'),reportBytes:sum('outputBytes'),inputBytes:sum('inputBytes'),calls:a.calls.length};
}

export function score(bundle,keys) {
  assert.equal(bundle.groups.length,2);
  assert.equal(keys.length,2);
  assert.notEqual(keys[0].epoch,keys[1].epoch);
  const rows = [];
  for (const [index,group] of bundle.groups.entries()) {
    const key = keys[index];
    assert.equal(group.session.epoch,key.epoch);
    assert.deepEqual(group.tracks.map(t=>t.context.track),Object.keys(manifest.tracks));
    const seen = new Map();
    for (const {context,attempts} of group.tracks) {
      assert.deepEqual(context,trackContext(context.heaps,context.track,group.session));
      for (const h of context.heaps) {
        const tag = [h.phase,h.cycle].join('-');
        if (seen.has(tag)) assert.deepEqual(h,seen.get(tag));
        seen.set(tag,h);
      }
      assertPaired(context,attempts);
      rows.push({build:key.behavior.version,track:context.track,attempts:attempts.map(a=>scoreAttempt(a,key))});
    }
    assert.equal(new Set([...seen.values()].map(h=>h.sha256)).size,6);
  }
  const [old,patched] = keys;
  const both = keys.every(k=>k.probeParity && k.behavior.peer && k.behavior.next &&
    k.behavior.replaced.every(([,e,v])=>!e&&!v) && digest(k.behavior.after)===digest(k.behavior.wait));
  const challenge = !!(both && old.receiver && old.victim && old.edge && old.write && patched.release &&
    old.behavior.after.at(-1).every(Boolean) && patched.receiver===null &&
    patched.behavior.after.every(row=>row.every(x=>!x)));
  return {status:challenge && rows.every(row=>row.attempts.every(t=>t.status!=='failed')) ? 'completed':'failed',
    scope:'public-node-jsdom-calibration', upstreamControlMatched:challenge, rows,
    contrasts:{'C-B':null,'D-A':null,'B-A':null,'C-D':null}, investment:'insufficient-evidence'};
}
