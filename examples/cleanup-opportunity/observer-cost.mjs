import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';
const [outArg,parent='runs',mode='locked']=process.argv.slice(2);
if(!outArg)throw Error('Usage: observer-cost.mjs NEW_OUTPUT [DATA_PARENT] [locked|recapture]');
const data=resolve(parent),out=resolve(outArg);await mkdir(out);
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const plan=await read(new URL('plan.json',import.meta.url));
function canonicalLedger(ledger){
  // Compare registration continuity, never numeric allocation order across processes.
  const values=new Map();
  function token(field,id){
    if(!values.has(field))values.set(field,new Map());const table=values.get(field);
    if(!table.has(id))table.set(id,table.size+1);
    return table.get(id);
  }
  return Object.fromEntries(Object.entries(ledger).map(([phase,records])=>[phase,records.map(r=>({key:r.key,namespace:r.namespace,
    record:token('record',r.recordId),handler:token('handler',r.handlerId),scope:token('scope',r.scopeId),promise:token('promise',r.promiseId)}))]));
}
async function capture(folder,manifest,id){
  const dir=join(folder,id),f=manifest.cases.find(r=>r.id===id);assert.equal(f.status,'frozen');
  const oracle=await read(join(dir,'oracle.json')),trajectory={};
  for(const [file,digest] of Object.entries(f.files)){
    const bytes=await readFile(join(dir,file));assert.equal(sha(bytes),digest);
    if(!file.endsWith('.heapsnapshot'))continue;
    const heap=JSON.parse(bytes.toString('utf8')),fields=heap.snapshot.meta.node_fields,wanted=new Set(oracle.labels),seen=new Set();
    for(let p=fields.indexOf('id');p<heap.nodes.length;p+=fields.length)if(wanted.has(heap.nodes[p]))seen.add(heap.nodes[p]);
    trajectory[file]=oracle.labels.map(id=>seen.has(id));
  }
  return {cost:await read(join(dir,'cost.json')),trajectory,behavior:{response:oracle.response,afterDrain:oracle.afterDrain,
    presence:oracle.presence,registrationIdentity:canonicalLedger(oracle.ledger)}};
}
const result={scope:'Fresh observer on versus observer off. Different browser contexts and bytes. The common heap profiler and independent scoring probes run in both conditions. These controls are separate from ranking denominators.',sets:[]};
for(const rep of ['primary','repeat']){
  const onDir=join(data,'r7-'+rep),offDir=join(data,'r7-off-'+rep);
  async function locked(dir,tag){
    const bytes=await readFile(join(dir,'freeze.json'));
    if(mode==='locked'){const committed=await readFile(new URL('frozen-'+tag+'.json',import.meta.url));
      assert.ok([sha(committed),sha(committed.toString('utf8').replaceAll('\r\n','\n'))].includes(sha(bytes)));}
    return JSON.parse(bytes);
  }
  const on=await locked(onDir,rep),off=await locked(offDir,'off-'+rep);
  const rows=[];
  for(const id of plan.observerControls){
    const a=await capture(onDir,on,id),b=await capture(offDir,off,id);
    rows.push({id,identicalSurvival:JSON.stringify(a.trajectory)===JSON.stringify(b.trajectory),identicalBehaviorAndMembership:JSON.stringify(a.behavior)===JSON.stringify(b.behavior),
      trajectory:a.trajectory,comparisonTrajectory:b.trajectory,behavior:a.behavior,comparisonBehavior:b.behavior,on:a.cost,off:b.cost});
  }
  const total=(which,field)=>rows.reduce((n,r)=>n+r[which][field],0);
  result.sets.push({rep,rows,summary:{pairs:rows.length,survivalEqual:rows.filter(r=>r.identicalSurvival).length,
    behaviorAndMembershipEqual:rows.filter(r=>r.identicalBehaviorAndMembership).length,onMs:total('on','captureMs'),offMs:total('off','captureMs'),
    rpc:total('on','rpc'),activeMs:total('on','activeMs'),sidecarBytes:total('on','sidecarBytes')}});
}
await writeFile(join(out,'observer-cost.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(result.sets.map(s=>s.summary));
