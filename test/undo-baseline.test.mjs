import test from 'node:test';
import assert from 'node:assert/strict';
import { unseal, read } from '../src/experiment/io.mjs';
import { local, config, blob } from '../experiments/undo-baseline/setup.mjs';
import { verify } from '../experiments/undo-baseline/verify.mjs';
import { projection, readsMatch } from '../experiments/undo-baseline/engines.mjs';
import { score, checkObservation } from '../experiments/undo-baseline/evaluator/score.mjs';

const dir=local('evidence');
const packets=unseal(dir,'predictions');
const labels=unseal(dir,'observations');
const review=unseal(dir,'review');

test('P06 is pinned, completed calibration with no investment or repair credit',()=>{
  assert.equal(verify(dir).status,'completed');
  assert.equal(blob(local('upstream/ybinding.ts')),config.sharedBlob);
  for (const v of config.variants) assert.equal(blob(local('upstream/'+v.name+'.ts')),v.pluginBlob);
  assert.equal(review.eligible,false);
  assert.equal(review.comparable,false);
  assert.equal(review.strictWinner,null);
  assert.equal(review.C,'unsupported');
  assert.equal(review.D,'unsupported');
  for (const row of review.rows) for(const r of row.results) {
    assert.equal(r.source,null);
    assert.equal(r.repair,null);
    if(row.build==='fixed') assert.equal(r.targets,null);
  }
});

test('same baseline plugin and view pairs persist only through retirement before the fix',()=>{
  assert.deepEqual(review.rows.map(r=>r.control.trajectory),[[1,2,3],[0,0,0]]);
  for(const [i,k] of labels.entries()){
    const o=checkObservation(packets[i].context,k);
    assert.ok(o.actions.every(a=>a.callbacksRemoved===2 && a.originRemoved && a.connected===4));
    for(const e of k.evidence){
      for(const [j,r] of k.ids.records.entries()){
        const alive=j===3 || e.i===0 || i===0 && j<3;
        assert.deepEqual(e.states[j],{plugin:alive,view:alive});
        const paths=e.paths.filter(p=>p[10]===r.plugin && p[12]===r.view);
        assert.deepEqual(paths.map(p=>p[1]),alive&&j<4?['undoStack','redoStack']:[]);
      }
    }
    assert.deepEqual(o.sham,o.proofs.at(-1).state);
    assert.deepEqual(o.intervention.map(step=>step.removed),[!i,!i]);
    assert.deepEqual(o.intervention[0].state[0],{plugin:!i,view:!i,keys:[0,i?0:1]});
    assert.deepEqual(o.intervention[1].state[0],{plugin:false,view:false,keys:[0,0]});
    for(const step of o.intervention) assert.deepEqual(step.state.slice(1),o.sham.slice(1));
    assert.deepEqual(o.feedback,[['abcXY',1],['abcX',1],['abcXZ',1],['abcX',1],['abcXZ',1]]);
  }
});

test('wrong edge, identity, isolate, probe parity or phase proof cannot certify retention',()=>{
  for (const corrupt of [
    k=>k.evidence[2].paths.pop(),
    k=>k.evidence[0].paths[0][6]=k.ids.history[1].map,
    k=>k.evidence[1].paths[0][12]=k.ids.records[3].view,
    k=>k.evidence[1].paths[0][11]='allocation',
    k=>k.evidence[1].hash=k.evidence[0].hash,
    k=>k.epoch=labels[1].epoch,
    k=>k.probeParity=false,
    k=>k.observations.proofs[4].phase='followup'
  ]) {
    const k=structuredClone(labels[0]);
    corrupt(k);
    assert.throws(()=>checkObservation(packets[0].context,k));
  }
});

test('destroying history, failed cleanup, unstable observation or broken peer forfeits the control',()=>{
  for(const corrupt of [
    o=>o.actions[1].callbacksRemoved=1,
    o=>o.actions[0].originRemoved=false,
    o=>o.sham[0].view=false,
    o=>o.intervention[0].state[0].view=false,
    o=>o.intervention[1].state[3].keys=[0,0],
    o=>o.feedback[4][1]=2
  ]){
    const keys=structuredClone(labels);
    corrupt(keys[0].observations);
    const result=score(packets,keys);
    assert.equal(result.status,'inconclusive');
    assert.ok(result.rows[0].results.every(r=>r.targets===null));
  }
});

test('labels are separate and the two timeline profiles read all five hashes in order',()=>{
  for(const {context,runs} of packets){
    const [a,selected,b,extra]=runs;
    assert.deepEqual(Object.values(context.common),[null,null,null,null,null]);
    assert.ok(!JSON.stringify(runs.map(r=>r.command)).match(/undoStack|redoStack|yundomanager|before|fixed|observations|labels/i));
    assert.equal(a.input,selected.input);
    assert.notEqual(a.input,b.input);
    assert.deepEqual(a.consumed,projection(context,'mounted'));
    for (const r of [a,selected]) {
      assert.equal(r.allTouched,true);
      assert.equal(r.verified,false);
      assert.deepEqual([...new Set(r.passes.map(p=>p.file))],['s3.heapsnapshot']);
    }
    assert.equal(b.input,extra.input);
    assert.deepEqual(b.consumed,extra.consumed);
    assert.deepEqual(b.consumed.map(h=>h.phase),['baseline','back','back','back','followup']);
    for (const r of [b,extra]){
      assert.ok(readsMatch(r.consumed,r.passes));
      const first=r.passes.map(p=>p.file).indexOf('s2.heapsnapshot');
      assert.ok(!readsMatch(r.consumed,r.passes.slice(first)));
      assert.ok(!readsMatch(r.consumed,[r.passes[first],...r.passes]));
      assert.ok(!readsMatch(r.consumed,[...r.passes,{...r.passes[0],sha256:'0'.repeat(64)}]));
    }
  }
});

test('no cherry picking a return, repeated heap, extra cue, invented budget, or unobserved full read',()=>{
  for(const corrupt of [
    c=>c.heaps[5].phase='back',
    c=>c.heaps[2].sha256=c.heaps[1].sha256,
    c=>delete c.heaps[0].sha256,
    c=>c.common.static='extra',
    c=>c.budget.wallMs++,
    c=>c.heaps[3].oracle=1
  ]) {
    const c=structuredClone(packets[0].context);
    corrupt(c);
    assert.throws(()=>projection(c,'series'));
  }
  for(const corrupt of [
    p=>p.context.actions='drift',
    p=>p.runs[0].verified=true,
    p=>p.runs[2].passes[0].bytes--,
    p=>p.runs[2].input=p.runs[0].input,
    p=>p.runs[3].data.endpoints.push({id:1,via:null})
  ]){
    const inputs=structuredClone(packets);
    corrupt(inputs[0]);
    assert.throws(()=>score(inputs,labels));
  }
});

test('saved audit keeps declared and inferred legacy origins separate',()=>{
  const audit=read(local('evaluator/provenance.json'));
  assert.equal(audit.files,248);
  assert.equal(audit.byReason['declared-node-v8-jsdom'],88);
  assert.equal(audit.byReason['matched-node-epoch-only'],38);
  assert.equal(audit.rows.reduce((sum,r)=>sum+r.files,0),audit.files);
  assert.ok(audit.rows.every(r=>r.reason!=='unknown'));
});
