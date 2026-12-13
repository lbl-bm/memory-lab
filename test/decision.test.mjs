import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { read, unseal } from '../src/experiment/io.mjs';
import { digest } from '../src/experiment/protocol.mjs';
import { validate, manifest, intake, inventory, local, trackContext, assertPaired } from '../experiments/decision/protocol.mjs';
import { rank, scoreAttempt, score } from '../experiments/decision/evaluator/score.mjs';
import { fromMeta } from '../experiments/decision/engines.mjs';
import { preflight } from '../experiments/decision/browser-intake.mjs';
import { verify } from '../experiments/decision/run.mjs';

const root=local('evidence');
const bundle=()=>JSON.parse(gunzipSync(readFileSync(local('evidence/predictions.json.gz'))));
const keys=()=>unseal(root,'labels');

test('intake is deduplicated and does not count calibration as independent browser cases',()=>{
  const meta=validate();
  assert.deepEqual([meta.intake,meta.calibration.length,meta.candidates.length],[8,3,5]);
  assert.deepEqual(meta.decisionEligible,[]);
  const answers=read(local('evaluator/key.json')).key;
  const bad=structuredClone(intake.cases);
  bad[3].family=bad[0].family;
  assert.throws(()=>inventory(bad,answers));
  answers[4].related.push(answers[0].url);
  assert.throws(()=>inventory(intake.cases,answers));
  assert.throws(()=>validate({...manifest,memsafe:{implementation:'static'}}));
  assert.throws(()=>validate({...manifest,budget:{...manifest.budget,topK:8}}));
  const audit=read(local('evaluator/audit.json'));
  assert.equal(audit.verified,30);
  assert.equal(audit.protocol,meta.protocol);
  for (const b of audit.batches) {
    const path=read(local('evaluator/key.json')).key.find(k=>k.id===b.id).evidence;
    const record=read(local('../../'+path)).results.find(r=>r.arm===b.build && r.mode===b.mode &&
      r.kind===({P01:'shared',P02:'slot',P03:'provider'})[b.id]);
    assert.deepEqual(b.expected,record.heaps);
  }
});

test('saved P02 run includes both Meta modes, native returns and no claimed universal winner',()=>{
  const live=verify(root);
  assert.equal(live.status,'completed');
  assert.equal(live.strictComparativeVerdict,null);
  assert.equal(live.upstreamControlMatched,true);
  const res=score(bundle(),keys());
  for (const r of res.rows) {
    const native=r.attempts.find(t=>t.arm==='B');
    assert.equal(native.calls,r.track==='returns'?1:null);
    assert.equal(r.attempts.some(t=>t.arm==='X'),r.track==='mounted');
    for (const t of r.attempts) {
      if (t.arm==='A') assert.equal(t.calls,r.track==='mounted'?1:3);
      if (['C','D'].includes(t.arm)) {
        assert.equal(t.status,'unsupported'); assert.equal(t.detection,null); assert.equal(t.timeMs,null);
      }
      assert.equal(t.repair,'unrun');
      if (r.build==='3.23.1' && t.detection) assert.equal(t.detection.top3,null);
    }
  }
});

test('repeated, missing or asymmetric phases, budgets and answers fail closed',()=>{
  const {context,attempts}=bundle().groups[0].tracks[1];
  assertPaired(context,attempts);
  for (const mutate of [
    c=>{c.heaps.pop();}, c=>{c.heaps[4].phase='final';}, c=>{c.heaps[4].sha256=c.heaps[0].sha256;},
    c=>{c.heaps[2].expectedObject='leaked';}
  ]) {
    const c=structuredClone(context); mutate(c);
    assert.throws(()=>trackContext(c.heaps,c.track,c.session));
  }
  for (const mutate of [
    a=>{a[0].calls.pop();}, a=>{a[0].calls[1].consumed[1].cycle=1;},
    a=>{a[1].calls[0].consumed[2].sha256='0'.repeat(64);}, a=>{a[2].handoff={answer:true};},
    a=>{a[0].input=digest({...context,common:{...context.common,sourceMaps:'extra'}});},
    a=>{a[0].input=digest({...context,budget:{...context.budget,topK:5}});},
    a=>{a[2].job.mode='triplet-screen';}, a=>{a[3].calls=[];}
  ]) {
    const copy=structuredClone(attempts); mutate(copy);
    assert.throws(()=>assertPaired(context,copy));
  }
  const swapped=keys().reverse();
  assert.throws(()=>score(bundle(),swapped));
});

test('no credit for merely passing through an object or sharing its class',()=>{
  assert.equal(fromMeta('unrecognized'),null);
  assert.equal(fromMeta('------1 cluster------'),null);
  assert.deepEqual(fromMeta('------0 clusters------'),[]);
  const paths = [1,2,3,4].map(id=>({id,links:[[44,digest('slot'),id]]}));
  const calls=[{paths:[paths[0],paths[2]]},{paths:[paths[1],paths[2],paths[3]]}];
  assert.deepEqual(rank(calls).map(p=>p.id),[1,2,3,4]);
  const row=scoreAttempt({job:{arm:'A',mode:'default'},status:'recorded',
    calls:calls.map(c=>({...c,reported:c.paths.length,elapsedMs:1,outputBytes:1,inputBytes:1}))},
    {receiver:44,edge:paths[0].links[0],shared:[9,'x',3]});
  assert.equal(row.detection.top3,false);
  assert.equal(row.detection.incidental,1);
  assert.equal(row.detection.edge,1);
  assert.equal(row.detection.siblingDirect,3);
  assert.equal(row.falseAccusation,null);
  assert.equal(row.source,'unsupported');
});

function log() {
  const h=digest('fixture');
  const points=[['baseline',0],['action',1],['return',1],['action',2],['return',2],['action',3],['return',3],['followup',3]];
  return {caseId:'P06',driver:'browser-ui',network:'loopback-only',requests:['http://127.0.0.1:4000/'],
    build:h,lock:h,source:h,sourceMaps:null,browser:h,actions:h,probeOnBehavior:h,probeOffBehavior:h,baselineWitness:h,
    events:points.map(([phase,cycle],i)=>({phase,cycle,epoch:'E',renderer:1,state:phase==='action'?digest('B'):h,
      input:'click',locator:'demo',elapsedMs:300,completion:'completed',siblingResponsive:true,
      heap:digest(i),gc:2,waitMs:phase==='followup'?1000:250}))};
}

test('synthetic browser logs test only admission checks, with no promotion to a verified case',()=>{
  assert.deepEqual(preflight(log()),{status:'awaiting-independent-review',eligible:false,heaps:6});
  for (const change of [x=>{x.events[2].completion='pending';},x=>{x.events[2].elapsedMs=10000;},
    x=>{delete x.baselineWitness;}]) {
    const x=log(); change(x); assert.equal(preflight(x).status,'unknown');
  }
  for (const change of [x=>{x.events[2].state=digest('B');},x=>{x.events[3].renderer=8;},
    x=>{x.events[4].siblingResponsive=false;},x=>{x.driver='jsdom';},x=>{x.requests=['https://example.org'];},
    x=>{x.probeOnBehavior=digest(5);},x=>{x.events[2].heap=x.events[0].heap;}]) {
    const x=log(); change(x); assert.throws(()=>preflight(x));
  }
});

test('historical ranks are derived from archived tool documents, not additional cases',async()=>{
  const {archived}=await import('../experiments/decision/evaluator/archive.mjs');
  const saved=read(local('evaluator/archive.json'));
  assert.deepEqual(archived(),saved);
  assert.equal(saved.decisionEligible,false);
  assert.equal(saved.result.length,6);
  assert.equal(new Set(saved.result.map(x=>x.caseId)).size,3);
});

test('recorded Meta path shows the responsibility edge without choosing the receiver as its endpoint',()=>{
  const {rows}=score(bundle(),keys());
  const selected=rows[0].attempts.find(a=>a.arm==='A' && a.mode==='selected');
  assert.equal(selected.detection.edge,2);
  assert.equal(selected.detection.direct,null);
  assert.equal(selected.detection.incidental,2);
  const native=rows[1].attempts.find(a=>a.arm==='B');
  assert.equal(native.detection.truncated,true);
  assert.equal(native.source,'unsupported');
  const [before,after]=keys();
  assert.match(before.write,/Extendable.ts:597:/);
  assert.match(after.release,/ExtensionManager.ts:388:/);
  assert.equal(after.edge,null);
  assert.ok([before,after].every(k=>k.probeParity && k.behavior.peer && k.behavior.next));
});
