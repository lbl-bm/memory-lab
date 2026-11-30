import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const report=JSON.parse(await readFile(resolve(process.argv[2]??'examples/paired-entry/results.json'),'utf8'));
const n=(list,p)=>list.filter(p).length;
let budgetRows=0,allRows=0;
for(const rep of ['a','b']){
 const rows=report.cases.filter(r=>r.capture===rep);
 assert.equal(rows.length,144);assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);
 for(const name of ['r4','r11','cold','shared']){
  const aggregate=report.summary[rep].all[name],tot={selected:0,hit3:0,hit10:0,mrr:0,den:0,normal3:0,normal10:0,mixed3:0,mixed10:0};
  for(const row of rows){
   tot.den+=n(row.positive,Boolean);const m=row.methods[name]??(name==='shared'&&row.kind==='history'?row.methods.cold:null);
   if(m?.status!=='produced')continue;
   const pos=m.targets.filter(t=>t.positive),neg=m.targets.filter(t=>!t.positive),normal=pos.length===0,mixed=!!pos.length&&!!neg.length;
   assert.equal(m.anomaly,'unknown');assert.ok(m.measuredSelection.maxPerGroup<=8);assert.ok(m.selectedCount<=64&&m.scope.selectedGroups<=16);
   assert.equal(m.targets.length,row.positive.length);assert.equal(m.selectedCount,row.methods.r4.selectedCount);
   for(const t of pos){tot.selected+=+t.selected;if(!t.rank)continue;assert.strictEqual(m.order[t.rank-1],t.id);assert.ok(t.tie[0]<=t.rank&&t.tie[1]>=t.rank);
    tot.hit3+=+(t.tie[1]<=3);tot.hit10+=+(t.tie[1]<=10);tot.mrr+=1/t.tie[1];}
   for(const cutoff of [3,10]){
    const ids=new Set(pos.map(t=>t.id)),non=m.order.slice(0,cutoff).filter(id=>!ids.has(id)).length;
    if(normal)tot['normal'+cutoff]+=non;if(mixed)tot['mixed'+cutoff]+=non;
   }
   const e=m.entry;
   if(e){
    assert.ok(e.added.length===e.displaced.length&&e.displaced.length<=2&&e.oldCount===e.newCount);
    const w=e.work;assert.equal(w.totalGraphWork,w.charged+w.literalEdges);
    if(name==='cold'){budgetRows++;assert.ok(w.totalGraphWork<=200000);
     if(m.paired.reason==='cold-pair-index-budget'&&w.lastHeader)assert.ok(w.lastHeader.minimumValidationRows>200000);}
    if(name==='shared'){assert.ok(row.control.sharedMatchesStockR11);assert.equal(row.sharedTwoOutputWork.totalGraphWork,w.totalGraphWork+row.sharedTwoOutputWork.referenceOrdinaryEdges);}
   }
  }
  assert.equal(tot.den,aggregate.planned);assert.equal(tot.selected,aggregate.selectedPositive);assert.equal(tot.hit3,aggregate.conservative3);
  assert.equal(tot.hit10,aggregate.conservative10);assert.ok(Math.abs(tot.mrr/tot.den-aggregate.conservativeMRR)<1e-10);
  for(const k of ['normal3','normal10','mixed3','mixed10'])assert.equal(tot[k],aggregate[k]);
 }
 const pub=report.publicAudit[rep];
 for(const c of pub){
  assert.deepEqual(c.actualOrdinary,c.expectedOrdinary);assert.deepEqual(c.actualReference,c.expectedReference);
  for(const k of ['usual','reference']){
   const doc=c.arms[k];
   if(c.id[0]==='C'){assert.deepEqual(doc.registry.map(v=>v.registered),k==='usual'?c.expectedOrdinary:c.expectedReference);
    assert.ok(doc.registry.every(v=>v.getChartAgrees));assert.ok(doc.publicBehavior.pre.every(x=>x.before.hash!==x.after.hash&&x.before.ink>0&&x.after.ink>0));}
   if(c.id==='C3')assert.ok(doc.publicBehavior.remount.every(x=>x.wasDetached&&x.sameCanvas&&x.sameChart&&x.changed));
   if(c.id==='C4'||c.id==='T3')assert.ok(doc.publicBehavior.sibling.length===4&&doc.publicBehavior.sibling.every(x=>x.changed));
  }
 }
 allRows+=rows.length;
}
assert.ok(report.controls.defaultChecks.every(x=>x.ok));assert.ok(report.timing.rows.every(r=>Object.values(r.methods).every(m=>m.exact)));
assert.equal(report.compactFormatOnly.positive.cold.rank,1);assert.equal(report.compactFormatOnly.sameScope.cold.rank,null);
console.log(JSON.stringify({windows:allRows,pairedColdBudgetsChecked:budgetRows,defaultGuards:report.controls.defaultChecks.length,serialTrials:report.timing.rows.length,decision:report.decision}));
