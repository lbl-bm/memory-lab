import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [firstFrozen,firstHoldout,secondFrozen,secondHoldout,destination]=process.argv.slice(2);
if(!destination)throw Error('Usage: node verify-replay.mjs FIRST_FROZEN FIRST_HOLDOUT SECOND_FROZEN SECOND_HOLDOUT NEW_JSON');
const read=async dir=>JSON.parse(await readFile(join(dir,'results.json'),'utf8'));
const hash=obj=>createHash('sha256').update(JSON.stringify(obj)).digest('hex');
function comparable(row,which){
  const r=row[which];
  const labels=r.targets?.map(({id,present,selected,rank,tie,state,reason,basis,finalBack,followup,dispatchBack,dispatchFollowup})=>
    ({id,present,selected,rank,tie,state,reason,basis,finalBack,followup,dispatchBack,dispatchFollowup}));
  return {id:row.id,run:r.status,exit:r.exit,status:r.reportStatus,anomaly:r.anomaly,scope:r.scope,ranked:r.ranked,
    order:r.orderedHash,unknown:r.unknownRows,labels,negative3:r.negativeReview3,negative10:r.negativeReview10};
}
const result={sets:[],total:0};
for(const [first,second] of [[firstFrozen,secondFrozen],[firstHoldout,secondHoldout]]){
  const a=await read(first),b=await read(second);
  assert.deepEqual(a.version,b.version);assert.equal(a.sets.length,b.sets.length);
  for(const [i,x] of a.sets.entries()){
    const y=b.sets[i];
    assert.equal(x.manifestSha256,y.manifestSha256);assert.equal(x.name,y.name);
    const out={set:x.name,manifestSha256:x.manifestSha256,paired:x.rows.length};
    for(const k of ['old','experiment']){
      const from=x.rows.map(r=>comparable(r,k)),to=y.rows.map(r=>comparable(r,k));
      assert.deepEqual(to,from);
      out[k+'ScoresAndOrderSha256']=hash(from);
    }
    result.total+=x.rows.length;result.sets.push(out);
  }
}
await writeFile(destination,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(result.total,'case-capture pairs identical across two full paired replays');
