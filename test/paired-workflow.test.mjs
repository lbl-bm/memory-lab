import test from 'node:test';
import assert from 'node:assert/strict';
import {compareRegistrations,guardWorkflow,prioritizePair} from '../src/paired-workflow.mjs';

const src='a'.repeat(64);
function edge(receiver,handler,scope='document',type='click',column=8){
  const site={sha256:src,line:1,column},shape=[['internal','bound_this']];
  const signature=JSON.stringify([scope,type,false,[src,1,column]]);
  return {scope,type,capture:false,site,signature,handler,receiver,shape,
    suffix:[{sourceId:handler,targetId:receiver,type:'internal',nameOrIndex:'bound_this'}]};
}
const trace=(pre,post,baseline=[])=>[baseline,pre,post,post,post,post];
const compare=(a,b,ids)=>compareRegistrations(a,b,'document',new Set(ids));
test('matches structural origins across independent ID spaces, including numerical collisions',()=>{
  const a=edge(7,10),x=edge(8,11,'aside','keyup',16);
  for(const [other,sibling] of [[8,7],[73000,85000]]){
    const b=edge(other,21),y=edge(sibling,20,'aside','keyup',16);
    const r=compare(trace([a,x],[a,x]),trace([b,y],[y]),[7,8]);
    assert.equal(r.decisions.find(v=>v.usualReceiver===7).status,'scoped-path-contrast');
    assert.equal(r.transitions.find(v=>v.usualReceiver===8).status,'both-persist');
    assert.equal(r.decisions[0].referenceReceiver,other);
  }
});
test('a separate persistent receiver in the action scope vetoes a differential even at another source site',()=>{
  const a=edge(7,10),b=edge(21,99),sideA=edge(8,11,'document','change',42),sideB=edge(90,13,'document','change',42);
  const result=compare(trace([a,sideA],[a,sideA]),trace([b,sideB],[sideB]),[7]);
  assert.equal(result.decisions.find(d=>d.usualReceiver===7).reason,'another-scoped-consumer-persists');
  assert.ok(result.transitions.some(t=>t.status==='usual-persists-reference-path-absent'));
});
test('ambiguous motif, new registration and an independent surviving holder withhold object promotion',()=>{
  const a=edge(7,10),b=edge(9,20);
  const s=edge(7,12,'aside','input',1),t=edge(9,22,'aside','input',1);
  const ambiguous=compare(trace([a,edge(17,31)],[a]),trace([b,edge(18,32)],[]),[7,17]);
  assert.ok(ambiguous.decisions.every(v=>v.reason==='ambiguous-receiver-mapping'));
  const alias=compare(trace([a,s],[a,s]),trace([b,t],[t]),[7]);
  assert.equal(alias.decisions[0].reason,'other-observed-owner-live');
  assert.deepEqual(alias.transitions.map(v=>v.status),['usual-persists-reference-path-absent','both-persist']);
  assert.equal(compare(trace([a],[a]),trace([b],[edge(9,99)]),[7]).decisions[0].reason,'missing-complete-path-contrast');
  assert.equal(compare(trace([a],[a]),trace([b],[edge(9,99,'document','keydown',12)]),[7]).decisions[0].reason,'reference-receiver-reregistered');
  assert.equal(compare(trace([a],[a]),trace([b],[]),[]).decisions[0].reason,'outside-r4-selection');
  assert.equal(compare(trace([a],[a]),trace([b],[],[b]),[7]).status,'unknown');
});
test('absent or unverified paths cannot add a rank; old bystanders stay in their original order',()=>{
  const a=edge(7,10),b=edge(20,21),bad={...a,receiver:null};
  assert.equal(compare(trace([bad],[bad]),trace([{...b,receiver:null}],[]),[7]).decisions.length,0);
  const old={ranked:[{nodeId:99,rank:1},{nodeId:100,rank:2}],unranked:[{nodeId:7,status:'unknown',reason:'holder-growth-not-sustained'},{nodeId:9}]};
  const r=compare(trace([a],[a]),trace([b],[]),[7]);const next=prioritizePair(old,r);
  assert.deepEqual(next.ranked.map(x=>x.nodeId),[7,99,100]);assert.deepEqual(next.unranked.map(x=>x.nodeId),[9]);
  assert.equal(prioritizePair(old,{decisions:[]}),old);assert.deepEqual(old.ranked.map(x=>x.nodeId),[99,100]);
});
test('public action and workflow gates distinguish invalid comparisons from completed controls',()=>{
  const op={selector:'#release',region:'#main',scope:'document'};
  const ready={main:1,side:0,value:'ready',attachment:'1',closed:''},post=Array.from({length:4},()=>({main:0,side:0,closed:'settled'}));
  const p={build:src,scriptDigests:[src],scopeKeys:['document'],route:'/screen',common:['open','use','close'],pre:ready,post,epochId:'a',beforeClose:'1',action:null};
  const b={...p,epochId:'b',beforeClose:'0',action:{...op,remaining:'0',completion:'done'}};
  const run=(x=p,y=b)=>guardWorkflow(op,{p:x,profile:'same'},{p:y,profile:'same'});
  assert.equal(run(),null);assert.match(run(p,{...b,epochId:'a'}),/epoch/);
  assert.match(run(p,{...b,build:'other'}),/build/);assert.match(run(p,{...b,route:'/other'}),/workflow/);
  assert.match(run(p,{...b,action:{...b.action,selector:'#other'}}),/wrong/);
  assert.match(run(p,{...b,action:{...b.action,completion:'pending'}}),/complete/);
  assert.match(run(p,{...b,beforeClose:'1'}),/complete/);
  const shared={...ready,main:2};assert.match(run({...p,pre:shared},{...b,pre:shared}),/multiple/);
  assert.match(run({...p,post:post.map(x=>({...x,main:1}))}),/still-open/);
});
