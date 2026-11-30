import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const sha=b=>createHash('sha256').update(b).digest('hex');
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
function normalized(stages){
  const aliases=new Map();
  const alias=id=>{if(id===null)return null;if(!aliases.has(id))aliases.set(id,aliases.size+1);return aliases.get(id);};
  return stages.map(s=>({owners:s.owners.map(o=>[alias(o.collection),o.members.map(x=>[x.key,alias(x.member),alias(x.callback)])]),response:s.response}));
}
function transitions(stages,prop){
  return stages.slice(1).map((s,i)=>{
    const old=stages[i].owners[0].members.map(v=>v[prop]),now=s.owners[0].members.map(v=>v[prop]);
    return {step:s.step,left:old.filter(x=>!now.includes(x)).length,arrived:now.filter(x=>!old.includes(x)).length,size:now.length};
  });
}
export async function auditCaptures(parent,plan){
  const sets=[],manifestFiles=[];
  for(const collection of ['r9-primary','r9-repeat']){
    const root=resolve(parent,collection),bytes=await readFile(join(root,'freeze.json')),manifest=JSON.parse(bytes),rows=[];
    manifestFiles.push(manifest);
    for(const spec of plan.cases){
      const entry=manifest.cases.find(c=>c.id===spec.id);assert.equal(entry.status,'frozen');
      const get=async f=>{const data=await readFile(join(root,spec.id,f));assert.equal(sha(data),entry.files[f]);return JSON.parse(data);};
      const short=await get('prefix.json'),long=await get('full.json'),o=await get('oracle.json');
      assert.equal(short.points.length,7);assert.equal(long.points.length,12);assert.deepEqual(short.rootIds,long.rootIds);
      assert.ok(short.points.every((v,i)=>v.path===long.points[i].path&&entry.files[v.path]));assert.notEqual(short.points[6].phase,long.points[6].phase);
      const extra=new Set(long.points.slice(short.points.length).map(p=>p.path)),extraCosts=o.cost.filter(c=>extra.has(c.file));
      assert.equal(extraCosts.length,5);assert.equal(o.cost.length,13);assert.deepEqual(o.presence.prefix,spec.prefixPresence);assert.deepEqual(o.presence.full,spec.fullPresence);
      const trace=normalized(o.stages),audit=o.labels.map((id,i)=>{
        const key=i+1,history=o.stages.map(s=>s.owners.map(holder=>holder.members.find(m=>m.key===key)??null));
        const first=history.find(s=>s[0])?.[0],end=history.at(-1);
        return {id,key,prefixPresent:o.presence.prefix[i],fullPresent:o.presence.full[i],primaryAtEnd:!!end[0],otherOwnerAtEnd:!!end[1],
          prefixResponse:o.stages[6].response.primary[i]??0,finalResponse:o.stages.at(-1).response.primary[i]??0,
          otherFinalResponse:o.stages.at(-1).response.secondary[i]??0,memberAtFirst:first?.member??null,handlerAtFirst:first?.callback??null,
          finalPrimaryMember:end[0]?.member??null,finalPrimaryHandler:end[0]?.callback??null,finalOtherHandler:end[1]?.callback??null};
      });
      const memberEvents=transitions(o.stages,'member'),cbEvents=transitions(o.stages,'callback');
      rows.push({id:spec.id,form:spec.form,source:spec.source??null,split:spec.split,positive:spec.positive,labels:audit,
        sampledTraceSha256:sha(JSON.stringify(trace)),prefixTraceSha256:sha(JSON.stringify(trace.slice(0,7))),
        prefixHeaps:7,fullHeaps:12,scorerHeaps:1,physicalHeaps:13,sharedLeadingBytes:7,additionalHeaps:extraCosts.length,
        prefixOccupancy:o.stages[6].owners[0].members.length,fullOccupancy:o.stages.at(-1).owners[0].members.length,
        reachedTen:o.actions.find(a=>a.size>=10)?.step??null,firstRealDeparture:o.actions.find(a=>a.left.length)?.step??null,
        leftAfterPrefix:sum(o.actions.filter(a=>a.step>5),a=>a.left.length),
        memberEvents,callbackEvents:cbEvents,capacityOnlyInIndependentScorer:10,
        acquisition:{totalMs:o.totalMs,extraBytes:sum(extraCosts,c=>c.bytes),extraGcSnapshotHashMs:sum(extraCosts,c=>c.gcMs+c.snapshotMs+c.hashMs),
          extraOracleMs:sum(extraCosts,c=>c.oracleMs??0),prefixBytes:sum(o.cost.filter(c=>!extra.has(c.file)&&c.file!=='mounted.heapsnapshot'),c=>c.bytes),
          scorerTargetBytes:o.cost.find(c=>c.file==='mounted.heapsnapshot').bytes}});
    }
    const matched=['Q','B'].map(f=>{
      const a=rows.find(r=>r.id===f+'2'),b=rows.find(r=>r.id===f+'3');
      return {fault:a.id,normal:b.id,samePrefixTrace:a.prefixTraceSha256===b.prefixTraceSha256,sameFullTrace:a.sampledTraceSha256===b.sampledTraceSha256,
        scope:'Exact sampled memberships and handler identity up to bijective ID renaming, member positions and observable responses. Independent case heaps have different bytes.'};});
    sets.push({name:collection,manifestSha256:sha(bytes),browser:manifest.browser,node:manifest.node,matched,rows});
  }
  const [a,b]=manifestFiles,independent=a.cases.flatMap(c=>Object.entries(c.files).filter(([f])=>f.endsWith('.heapsnapshot')).map(([f,h])=>b.cases.find(r=>r.id===c.id).files[f]!==h));
  return {sets,pairedPhysical:independent.length,differentByteHashes:independent.filter(Boolean).length};
}
