import test from 'node:test';
import assert from 'node:assert/strict';
import {batchEvidence,validateRounds} from '../src/batch-retention.mjs';

function input(){
  const epoch='one',recipe='a'.repeat(64),points=Array.from({length:6},(_,i)=>({phase:i===0?'baseline':i===5?'followup':'back',
    cycle:Math.min(i,4),epochId:epoch,sha256:String(i+1).padStart(64,'0')}));
  return {identity:{epochId:epoch},points,batchWork:{version:1,epoch,recipe,points:points.map((p,i)=>({
    ...p,epoch,recipe,ordinal:i,samples:Array.from({length:3},()=>[2*p.cycle,2*p.cycle,0]),taskAcks:1,frames:2}))}};
}
function measure(slots,{diagnostic=true,pathEdges=0,base=[],digestMismatch=false,rootShift=false}={}){
  const s=input(),b=batchEvidence(s,diagnostic);b.setPathWork(pathEdges);b.setBaseline(new Set(base));
  const edge=(a,c,n)=>({source:{type:'object',id:a},target:{type:'object',id:c},type:'property',nameOrIndex:n});
  const inst=[3,4,5,6].map((id,i)=>({nodeId:id,path:{path:{declaredRootId:1,edges:[edge(1,2,'store'),edge(2,id,'s'+i)]}}}));
  const ranks={ranked:[],unranked:inst.map(x=>({nodeId:x.nodeId,reason:'holder-growth-not-sustained'}))};
  b.configure({groups:[{instances:inst}]},new Map());
  for(const [i,ids] of slots.entries()){
    b.slice(i,1,1)?.push({kind:'property',slot:'store',id:rootShift&&i===2?7:2});
    const list=b.slice(i,2,ids.length);for(const [j,id] of ids.entries())if(id)list?.push({kind:'property',slot:'s'+j,id});
  }
  if(digestMismatch)b.bind(Buffer.from('different'),5);
  return b.finish(ranks);
}
const accumulating=[[],[3],[3,4],[3,4,5],[3,4,5,6],[3,4,5,6]];
test('real completions, independent quiet checks, digest and phase sequencing are required',()=>{
  const s=input();assert.equal(validateRounds(s),null);
  for(const [change,reason] of [[w=>w.points[2].samples.forEach(a=>{a[0]++;a[1]++;}),'unequal-completed-work'],
    [w=>w.points[1].samples[0][2]++,'workflow-not-idle'],[w=>w.points.reverse(),'checkpoint-binding-mismatch'],
    [w=>w.points[3].frames=0,'quiet-check-missing']]){
    const x=structuredClone(s);change(x.batchWork);assert.equal(validateRounds(x),reason);
  }
  assert.equal(measure(accumulating,{digestMismatch:true}).proof.reason,'heap-byte-mismatch');
});
test('finite diagnostic uses distinct new IDs on exact paths; future use remains unknown',()=>{
  const p=measure(accumulating);assert.deepEqual(p.ranking.ranked.map(r=>r.nodeId),[3,4,5]);
  assert.equal(p.proof.status,'unknown');assert.deepEqual(measure(accumulating,{diagnostic:false}).ranking.ranked,[]);
  assert.equal(measure(accumulating,{base:[3,4]}).ranking.ranked.length,0);
  assert.equal(measure(accumulating,{rootShift:true}).ranking.ranked.length,0);
  assert.equal(measure([[],[3],[3,3],[3,3],[3,3],[3,3]]).ranking.ranked.length,0);
  assert.equal(measure([...accumulating.slice(0,-1),[]]).ranking.ranked.length,0);
});
test('extra charging shares the remaining BFS budget and a partial route cannot promote',()=>{
  const p=measure(accumulating,{pathEdges:199999});assert.equal(p.proof.reason,'shared-graph-budget-exhausted');
  assert.ok(p.proof.work.totalGraphWork<=200000);assert.equal(p.ranking.ranked.length,0);
});
