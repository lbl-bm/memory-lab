import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const d=JSON.parse(await readFile(process.argv[2]??'examples/action-attribution/results.json','utf8'));
const methods=['r4','r11','r13','r14'];
for(const rep of ['a','b']){
 const historical=d.history.filter(r=>r.rep===rep);
 assert.equal(historical.length,144);assert.ok(historical.every(x=>x.exact));assert.equal(historical.filter(x=>x.fullExact).length,28);
 for(const set of ['development','independent']){
  const rows=d.rows.filter(r=>r.rep===rep&&r.set===(set==='development'?'original':'new'));
  assert.equal(rows.length,set==='development'?12:9);
  for(const m of methods){
   const q=d.quality[rep][set][m];let positives=0,h3=0,h10=0,rr=0,missing=0,normal=0,mixed=0,manual=0,raw=0,unknown=0;
   for(const r of rows){
    const s=r.methods[m],ids=new Set(s.targets.filter(t=>t.positive).map(t=>t.id));assert.equal(s.status,'produced');
    assert.equal(s.anomaly,'unknown');positives+=ids.size;
    for(const t of s.targets.filter(t=>t.positive)){
     if(!t.tie){missing++;continue;}
     assert.equal(s.ranked[t.rank-1],t.id);assert.ok(t.tie[0]<=t.rank&&t.rank<=t.tie[1]);
     h3+=+(t.tie[1]<=3);h10+=+(t.tie[1]<=10);rr+=1/t.tie[1];
    }
    const other=s.ranked.slice(0,10).filter(i=>!ids.has(i)).length;
    if(!ids.size)normal+=other;else if(r.positive.includes(false))mixed+=other;
    for(const line of s.records??[]){raw++;manual+=+line.required;unknown+=+(line.outcome==='unknown');if(line.outcome==='unknown')assert.equal(line.required,true);}
    if(m==='r14'){
     assert.equal(r.audit.failures.length,0);assert.equal(r.audit.visible,r.audit.records.length);
     assert.equal(r.audit.records.filter(v=>v.kind==='path').length,r.methods.r13.expanded.rawPaths);
     assert.equal(r.audit.records.filter(v=>v.kind==='receiver').length,r.methods.r13.expanded.rawReceivers);
     assert.ok(s.work.totalGraphWork<=200000&&s.groups<=16&&s.objects===r.methods.r4.objects&&s.objects<=64&&s.perGroup<=8);
     assert.equal(r.capture.reference.savedHeaps,0);assert.equal(r.capture.reference.actualSnapshotCalls,0);assert.equal(r.capture.reference.referenceProfilerCalls,0);
    }
   }
   assert.deepEqual([positives,h3,h10,missing,normal,mixed,raw,manual,unknown],[q.positive,q.hit3,q.hit10,q.positiveUnranked,q.normal10,q.mixed10,q.rawUnits,q.manualUnits,q.unknownUnits]);
   assert.ok(Math.abs(rr/positives-q.conservativeMRR)<1e-10);
  }
 }
 assert.ok(d.gates[rep].behavior.checks.length===9);
}
assert.equal(d.guards.length,20);assert.equal(d.guards.filter(r=>r.requiredPairLine&&r.retainedSingle&&r.reason===r.expected).length,16);
assert.equal(d.guards.filter(r=>r.required===4&&r.attributed===0&&r.ranked.length===0).length,4);assert.equal(d.childRows.length,42);assert.equal(d.serial.length,12);assert.ok(d.serial.every(t=>methods.every(m=>t.methods[m].identical)));
assert.ok(d.defaults.every(v=>v.identical));assert.equal(d.defaults.length,4);
const pass=Object.values(d.gates).every(g=>Object.values(g.criteria).every(Boolean));
assert.equal(d.decision,pass?'conditional-improvement-retain-default-r4':'no-net-improvement-retain-r4');
console.log(JSON.stringify({historicalWindows:d.history.length,fullReferenceHistoricalReplays:d.history.filter(r=>r.fullExact).length,pairedWindows:d.rows.length,reviewAudits:d.childRows.length,controls:d.guards.length,decision:d.decision}));
