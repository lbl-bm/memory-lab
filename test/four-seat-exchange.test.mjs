import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeFour} from '../src/four-seat-exchange.mjs';

function sample(){
 const key=n=>'f'+n,id=(n,i)=>100*n+i;
 const points=[{phase:'baseline',cycle:0},...[1,2,3].map(cycle=>({phase:'back',cycle})),{phase:'followup',cycle:3}];
 const groups=Array.from({length:16},(_,n)=>({familyKey:key(n),instances:[1,2,3,4].map(i=>({nodeId:id(n,i),firstObservedCycle:1})),
  selectedInstanceCount:4,omittedInstanceCount:4,cohorts:[{firstObservedCycle:1,selectedInstanceCount:4}]}));
 const catalog=new Map(groups.map((g,n)=>[g.familyKey,{sampleOrder:Array.from({length:8},(_,i)=>id(n,i+1))}]));
 const family={familyKey:'incoming',classification:'stable-new-survivors'},ids=new Map(groups.map(g=>[g.familyKey,new Set(catalog.get(g.familyKey).sampleOrder)]));
 ids.set(family.familyKey,new Set([9999]));const all=new Set([...ids.values()].flatMap(s=>[...s]));
 return {points,options:{maxGroups:16,maxInstances:64,maxInstancesPerGroup:8},comparison:{candidates:[...groups,family]},indexes:points.map((_,i)=>({allIds:i?all:new Set(),byGroup:i?ids:new Map()})),
  baseline:{groups,selectedInstanceCount:64},evidence:{receiver:9999,peer:1501,destination:{}},catalog,meter:{work:{indexProbes:2,slotEdges:4},add(){}},
  describe:(id)=>({nodeId:id,firstObservedCycle:1}),select:()=>({groups:[{familyKey:'incoming',instances:[{nodeId:9999}],omittedInstanceCount:0}]})};
}
test('fixed-budget exchange protects a verified sibling, evicts four and refills from three cached families',()=>{
 const args=sample(),before=JSON.stringify(args.baseline),result=exchangeFour(args);
 assert.equal(result.report.status,'exchanged');assert.deepEqual(result.report.displaced,[1401,1402,1403,1404]);
 assert.deepEqual(new Set(result.report.added),new Set([9999,5,105,205]));assert.equal(result.selection.groups.length,16);
 assert.equal(result.selection.selectedInstanceCount,64);assert.ok(result.report.exchangeCharged<=4096);
 assert.equal(JSON.stringify(args.baseline),before);
});
test('no partial exchange for missing evidence, unavailable fillers or over-budget materialization',()=>{
 for(const [set,why] of [[a=>a.evidence={reason:'no-completion'},'no-completion'],[a=>{for(const v of a.catalog.values())v.sampleOrder.length=4;},'three-existing-cohort-seats-unavailable'],
  [a=>{a.indexes[3].byGroup.set('incoming',new Set([9999,...Array.from({length:1000},(_,i)=>30000+i)]));},'four-seat-comparison-budget']]){
  const a=sample();set(a);const x=exchangeFour(a);assert.equal(x.report.reason,why);assert.equal(x.selection,a.baseline);assert.deepEqual(x.report.displaced,[]);
 }
});
