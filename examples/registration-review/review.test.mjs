import test from 'node:test';
import assert from 'node:assert/strict';
import { verifiedRemovals, groupRetainedObjects } from './review.mjs';
const er=(handlerId)=>({type:'click',capture:false,handlerId});
const roots=(handlers)=>[{rootId:1,backendNodeId:11,entries:handlers.map(er)}];
const last=roots([7,8,9]);
const series={identity:{epochId:'isolate'},listenerInventory:{checkpoints:[{phase:'followup',cycle:5,snapshotSha256:'a'.repeat(64),before:last,after:last}]}};
const proof=()=>({version:1,epochId:'isolate',phase:'followup',cycle:5,snapshotSha256:'a'.repeat(64),checks:[
  {kind:'no-op',controllerId:null,before:structuredClone(last),after:structuredClone(last)},
  {kind:'AbortController.abort',controllerId:42,before:structuredClone(last),after:roots([8])},
  {kind:'AbortController.abort',controllerId:43,before:roots([8]),after:roots([])}
]});
const ranking={anomalyAssessment:{status:'unknown'},listenerWitness:{status:'observed'},ranked:[7,8,9].map((v,i)=>({rank:i+1,nodeId:100+v,observations:[true,true],
  observedPath:{registration:{rootId:1,backendNodeId:11,eventType:'click',capture:false,originalHandlerId:v}}}))};
test('two separately observed release handles remain two review units on the same owner',()=>{
 const verified=verifiedRemovals(series,proof(),new Set([42,43]));
 const groups=groupRetainedObjects(ranking,verified).groups;
 assert.deepEqual(groups.map(g=>g.children.map(x=>x.rank)),[[1,3],[2]]);
 assert.deepEqual(groups[0].children[1],ranking.ranked[2]);
 assert.deepEqual(groups.map(g=>g.folded),[1,0]);
});
test('missing, wrong-epoch, changed-hash, unbracketed, added or reused handles cannot collapse children',()=>{
 const mutations=[p=>p.epochId='other',p=>p.snapshotSha256='b'.repeat(64),p=>p.checks[0].after=roots([7]),
  p=>p.checks[1].after=roots([8,10]),p=>p.checks[2].before=last,p=>p.checks[2].controllerId=42,p=>p.checks[1].controllerId=123];
 for(const mutate of mutations){const p=proof();mutate(p);const result=verifiedRemovals(series,p,new Set([42,43]));
   assert.equal(result.status,'unavailable');assert.equal(groupRetainedObjects(ranking,result).folded,0);}
 const empty=verifiedRemovals(series,null,new Set());
 assert.equal(groupRetainedObjects(ranking,empty).groupCount,3);
});
test('one action does not fold across event, owner, capture, missing followup or absent R4 witness',()=>{
 const v=verifiedRemovals(series,proof(),new Set([42,43]));
 for(const change of [r=>r.observedPath.registration.rootId++,r=>r.observedPath.registration.capture=true,r=>r.observedPath.registration.eventType='other',r=>r.observations[1]=false]){
   const sample=structuredClone(ranking);change(sample.ranked[2]);assert.equal(groupRetainedObjects(sample,v).folded,0);
 }
 const unavailable=structuredClone(ranking);unavailable.listenerWitness.status='unknown';
 assert.equal(groupRetainedObjects(unavailable,v).folded,0);
});
