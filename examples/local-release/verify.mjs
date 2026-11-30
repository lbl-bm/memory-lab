import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const d=JSON.parse(await readFile(process.argv[2]??'examples/local-release/results.json','utf8'));
let inputs=0,checks=0;
for(const rep of ['a','b']){
 const real=d.cases.filter(r=>r.rep===rep),original=d.original.filter(r=>r.rep===rep);inputs+=real.length+original.length;
 assert.equal(real.length,12);assert.equal(original.length,144);assert.ok(original.every(r=>r.status==='produced'&&r.exact));
 for(const which of ['known','independent','fresh']){
  const rows=real.filter(r=>which==='fresh'||(which==='known')===(r.set==='known'));
  for(const m of ['r4','r11','strict12','diagnostic12','local13']){
   let total=0,h3=0,h10=0,mrr=0,selected=0,n3=0,n10=0,m3=0,m10=0;
   for(const r of rows){
    total+=r.positive.filter(Boolean).length;const s=r.methods[m];
    if(!s?.metrics)continue;
    const pos=s.targets.filter(t=>t.positive),ids=new Set(pos.map(t=>t.id));assert.equal(s.anomaly,'unknown');
    for(const t of pos){selected+=+t.selected;if(t.rank){assert.equal(s.order[t.rank-1],t.id);h3+=+(t.tie[1]<=3);h10+=+(t.tie[1]<=10);mrr+=1/t.tie[1];}}
    for(const k of [3,10]){const n=s.order.slice(0,k).filter(id=>!ids.has(id)).length;
     if(!pos.length){if(k===3)n3+=n;else n10+=n;}else if(r.positive.includes(false)){if(k===3)m3+=n;else m10+=n;}}
   }
   const q=d.quality[rep][which][m];assert.deepEqual([total,selected,h3,h10,n3,n10,m3,m10],[q.positive,q.selected,q.worst3,q.worst10,q.normal3,q.normal10,q.mixed3,q.mixed10]);assert.ok(Math.abs(mrr/total-q.conservativeMRR)<1e-10);
  }
 }
 for(const r of real){
  const c=r.capture.reference,s=r.methods.local13;assert.equal(c.heapCount,0);assert.equal(c.heapBytes,0);assert.equal(c.ordinary,null);
  assert.ok(!Object.keys(c.local.byMethod).some(k=>k.startsWith('HeapProfiler.')||k==='Runtime.queryObjects'));
  assert.equal(c.local.calls,Object.values(c.local.byMethod).reduce((n,x)=>n+x.calls,0));
  assert.equal(c.local.responseBytes,Object.values(c.local.byMethod).reduce((n,x)=>n+x.responseBytes,0));
  assert.equal(c.stages.length,6);assert.ok(c.stages.every(t=>t.ordinaryHeapSha===null));
  assert.equal(r.budget.graphWork,r.budget.additional+r.budget.literal);assert.ok(r.budget.graphWork<=200000&&r.budget.maxPerGroup<=8&&r.budget.groups<=16);
  assert.equal(r.budget.objects,r.methods.r4.selected.length);assert.ok(r.budget.objects<=64&&r.budget.added.length===r.budget.displaced.length&&r.budget.displaced.length<=2);
  assert.ok((s.paired?.transitions??[]).every(t=>t.referenceReceiver===null&&t.registrationContinuity==='unknown'));checks++;
 }
 for(const id of ['S3','T1','F1','M1'])assert.deepEqual(real.find(r=>r.id===id).methods.local13.targets.find(t=>t.positive).tie,[1,1]);
 for(const [id,why] of [['F4','usual-callback-rebound'],['F5','once-registration-continuity-unobservable'],['F3','another-scoped-consumer-persists'],['M3','another-scoped-consumer-persists']]){
  const r=real.find(r=>r.id===id);assert.ok(r.methods.local13.paired.decisions.some(t=>t.reason===why));assert.equal(r.methods.local13.metrics.hit3,0);
 }
}
assert.equal(d.guards.length,16);assert.ok(d.guards.every(r=>r.reason===r.expected&&r.sameRanking&&r.within));
assert.equal(d.timing.length,8);assert.ok(d.timing.every(r=>Object.values(r.methods).every(m=>m.exact)));assert.ok(d.defaults.every(v=>v.identical));
assert.ok(d.interference.cases.every(c=>Object.values(c.arms).every(a=>a.samePublic&&a.sameWeak)));
assert.deepEqual(d.calibration.cases.map(c=>[c.expected,c.responded,c.costs.listenerRows]),[[0,0,0],[8,8,8],[32,32,32],[33,33,0],[256,256,0],[2048,2048,0]]);
console.log(JSON.stringify({scoredWindows:inputs,damagedReceipts:d.guards.length,zeroHeapReferenceArms:checks,decision:d.decision}));
