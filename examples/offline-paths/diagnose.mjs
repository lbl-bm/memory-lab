import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
const file = name => new URL('../' + name + '.json', import.meta.url);
const sources = {};
async function source(name) {
  const bytes = await readFile(file(name));
  sources[name] = createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
}
const third = await source('ranking-quality/comparison');
await source('ranking-quality/replication');
const fourth = await source('browser-witness/comparison'), fifth = await source('registration-review/results');
const sixth = await source('dispatch-witness/results'), seventh = await source('cleanup-opportunity/results');
const rows = [], caps = {}, methods = {};
for (const set of seventh.sets) {
  for (const row of set.rows) {
    const partial = !!(row.r4.omittedGroups || row.r4.omittedInGroups);
    const c = caps[partial ? 'selectionTruncated' : 'selectionComplete'] ??= {cases:0, positives:0, unselected:0, noVerifiedPath:0, ranks4to10:0, top3:0};
    c.cases++;
    const old5 = fifth.sets.find(s=>s.name===set.name)?.rows.find(v=>v.id===row.id);
    const old6 = sixth.sets.find(s=>s.name===set.name)?.rows.find(v=>v.id===row.id);
    if(old5) assert.equal(old5.orderedHash,row.r4.orderedHash);
    if(old6){assert.equal(old6.old.orderedHash,row.r4.orderedHash);assert.equal(old6.experiment.orderedHash,row.r6.orderedHash);}
    for (const [index,t] of row.r4.targets.entries()) {
      if (!t.positive) continue;
      c.positives++;
      const classify = t => !t.selected?'unselected':!t.rank?'noVerifiedPath':t.rank>10?'rankAfter10':t.rank>3?'ranks4to10':'top3';
      c[classify(t)]++;
      const ranks={};
      for(const name of ['r4','r6','r7']){
        const target=row[name].targets[index],stage=classify(target);
        const bin=methods[name]??={};bin[stage]=(bin[stage]??0)+1;
        ranks[name]={rank:target.rank,stage,reason:target.reason};
      }
      let missing=null;
      if(!t.rank && set.name.startsWith('quality'))missing='native-chain-without-native-registration-observation';
      else if(!t.rank && row.id==='X01')missing='opaque-dispatch-map-and-shortcut-without-supported-chain';
      else if(!t.rank && row.r6.targets[index].rank)missing='application-receiver-proof-outside-R4';
      const condition=row.r7.cleanup?.reason??row.r7.cleanup?.status??null;
      rows.push({set:set.name,id:row.id,objectId:t.id,partial,ranks,missingWitness:missing,independentR7Condition:condition});
    }
  }
}
const result={sources,caps,methods,rows,
  originalR3:third.cases.filter(c=>c.positive).map(c=>({id:c.id,older:c.old.rank,round3:c.next.rank,stage:c.next.targetStage})),
  originalR4:fourth.groups.map(g=>({id:g.id,selected:g.metrics.all.after.selectedPositives,ranked:g.metrics.all.after.rankedPositives,total:g.metrics.all.after.positives})),
  originalR5:'Object-order hashes checked against every overlapping R5 row. Groups are not object ranks.',
  originalR6:'Both object-order hashes cross-checked on every overlapping row.',
  interpretation:'Truncation is a case property. Target selection is independently scored. Missing evidence is an orthogonal axis and is not an extra missed target. Omitted-family populations and unlabeled losses are unknown.'};
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({caps,methods}));
