import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [outArg, engineArg = 'runs/r6-holdout', freshArg = 'runs'] = process.argv.slice(2);
if (!outArg) throw Error('Usage: node guards.mjs NEW_OUTPUT [ARCHIVED_ENGINE_PARENT] [FRESH_DATA_PARENT]');
const out=resolve(outArg), engine=resolve(engineArg), fresh=resolve(freshArg);
const oldData=resolve('../memory-lab-registration-review/runs/isolated-action/review-primary');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const sha=b=>createHash('sha256').update(b).digest('hex');
const {observeListenerReceivers}=await import(pathToFileURL(join(engine,'experiment/src/listener-witness.mjs')));
const {jquery371}=await import(pathToFileURL(join(engine,'experiment/src/jquery-dispatch.mjs')));
await mkdir(out);
const result={withoutAdapter:[],invalidStage:[],graphControls:[],selectiveRelease:[],weakOnly:[],witnessScope:'Archived R6 implementation on local snapshot bytes; heap edits exist only in scorer memory.'};
async function cli(which,series,name,flags){
  const argv=[join(engine,which,'src/cli.mjs'),'candidates','--series',series,'--output',join(out,name),...flags];
  const p=spawnSync(process.execPath,argv,{encoding:'utf8',timeout:120000,windowsHide:true});
  assert.ok([0,2].includes(p.status),p.stderr || p.error?.message);
  const v=JSON.parse(p.stdout);
  return {report:await read(v.resultPath),md:await readFile(v.markdownPath),argv};
}
for(const [id,folder] of [['J01',oldData],['J02',oldData],...['H01','H06','X03'].map(id=>[id,join(fresh,'dispatch-primary')])]){
  const series=join(folder,id,'series.json');
  for(const flags of [[],['--rank-retention']]){
    const name=id+(flags.length?'-ranked':'-default');
    const a=await cli('old',series,name+'-old',flags), b=await cli('experiment',series,name+'-new',flags);
    delete a.report.resources;delete b.report.resources;
    assert.deepEqual(b.report,a.report);assert.deepEqual(b.md,a.md);
    result.withoutAdapter.push({id,mode:flags.length?'R4 ranking':'default',jsonWithoutResourcesSha256:sha(JSON.stringify(a.report)),markdownSha256:sha(a.md)});
  }
}
const control=join(oldData,'J01'), manifest=await read(join(control,'series.json'));
for(const point of manifest.points)point.path=join(control,point.path);
for(const [reason,change] of [
  ['listener-snapshot-digest-mismatch',inv=>{inv.checkpoints.at(-1).snapshotSha256=inv.checkpoints.at(-2).snapshotSha256;}],
  ['unverified-engine-profile',inv=>{inv.profile.jsVersion+='-other';}],
  ['listener-epoch-mismatch',inv=>{inv.epochId+='-previous';}],
  ['listener-checkpoint-mismatch',inv=>{inv.checkpoints.at(-1).phase='back';}],
  ['incomplete-or-changing-listener-inventory',inv=>{inv.checkpoints.at(-1).after[0].entries=[];}],
]){
  const v=structuredClone(manifest);change(v.listenerInventory);
  const series=join(out,reason+'.json');await save(series,v);
  const run=await cli('experiment',series,reason,['--rank-retention','--dispatch-witness']);
  assert.equal(run.report.retentionRanking.listenerWitness.reason,reason);
  assert.equal(run.report.retentionRanking.ranked.some(r=>r.growthBasis==='verified-dispatch-cohort'),false);
  result.invalidStage.push({reason,dispatchRanked:0,anomaly:run.report.retentionRanking.anomalyAssessment.status});
}
const invalid=spawnSync(process.execPath,[join(engine,'experiment/src/cli.mjs'),'candidates','--dispatch-witness','--series',join(control,'series.json'),'--output',join(out,'bad-flags')],{encoding:'utf8',windowsHide:true});
assert.ok(invalid.status!==null && invalid.status!==0);
assert.match(invalid.stdout+invalid.stderr,/--rank-retention/);
result.flagRequiresRanking=true;

function graphIndex(heap){
  const m=heap.snapshot.meta,n=m.node_fields,e=m.edge_fields,nt=n.indexOf('name'),ni=n.indexOf('id'),nc=n.indexOf('edge_count');
  const et=e.indexOf('type'),en=e.indexOf('name_or_index'),to=e.indexOf('to_node'),types=m.edge_types[et];
  const byId=new Map();
  for(let i=0,j=0;i<heap.nodes.length;i+=n.length){
    byId.set(heap.nodes[i+ni],{node:i,start:j});j+=heap.nodes[i+nc]*e.length;
  }
  function find(id,kind,name){
    const {node,start}=byId.get(id), offsets=[];
    for(let j=start;j<start+heap.nodes[node+nc]*e.length;j+=e.length){
      const t=types[heap.edges[j+et]],k=t==='element'?heap.edges[j+en]:heap.strings[heap.edges[j+en]];
      if(t===kind && k===name)offsets.push(j);
    }
    assert.equal(offsets.length,1);
    return offsets[0];
  }
  return {byId,find,kind:et,name:en,to,nodeName:nt,types};
}
function observe(heap,roots,labels){
  const obs=observeListenerReceivers(heap,roots,new Set(),{adapters:[jquery371],dispatchTargets:new Set(labels)});
  assert.equal(obs.reason,undefined);
  return [...obs.witnesses.values()].filter(v=>v.dispatch);
}
const checkpoint=manifest.listenerInventory.checkpoints.at(-2), bytes=await readFile(manifest.points.at(-2).path);
assert.equal(sha(bytes),checkpoint.snapshotSha256);
const heap=JSON.parse(bytes), labels=(await read(join(control,'oracle.json'))).labels;
const proof=observe(heap,checkpoint.before,labels).find(w=>w.targetId===labels[0]);
assert.ok(proof);
const d=proof.dispatch, g=graphIndex(heap);
const handler=g.find(d.recordId,'property','handler'), native=g.find(d.storeId,'property','handle');
const item=d.storage.find(e=>e.type==='element');
const arrayMember=g.find(d.arrayId,'element',item.nameOrIndex),s=g.find(d.scriptId,'internal','source');
const sourceIndex=heap.nodes[heap.edges[s+g.to]+g.nodeName], versionIndex=heap.strings.indexOf('3.7.1');
assert.ok(versionIndex>=0);
function replace(arr,key,value){const prev=arr[key];arr[key]=value;return ()=>{arr[key]=prev;};}
const controls=[
  ['weak handler slot',()=>replace(heap.edges,handler+g.kind,g.types.indexOf('weak'))],
  ['shortcut membership',()=>replace(heap.edges,arrayMember+g.kind,g.types.indexOf('shortcut'))],
  ['opaque internal handler slot',()=>replace(heap.edges,handler+g.kind,g.types.indexOf('internal'))],
  ['renamed handler slot',()=>replace(heap.edges,handler+g.name,heap.strings.indexOf('events'))],
  ['different native handle in the same store',()=>replace(heap.edges,native+g.to,g.byId.get(d.applicationHandlerId).node)],
  ['different code bytes with the same library version',()=>replace(heap.strings,sourceIndex,'!'+heap.strings[sourceIndex].slice(1))],
  ['wrong runtime jQuery version with exact script bytes',()=>replace(heap.strings,versionIndex,'3.7.2')],
  ['non-direct selector record',()=>replace(heap.edges,g.find(d.recordId,'property','selector')+g.to,g.byId.get(proof.registration.rootId).node)],
  ['different private cache property',()=>replace(heap.edges,g.find(proof.registration.rootId,'property',d.ownerProperty)+g.name,heap.strings.indexOf('events'))],
];
for(const [name,edit] of controls){
  const undo=edit();
  try{assert.equal(observe(heap,checkpoint.before,labels).length,0);}
  finally{undo();}
  assert.equal(observe(heap,checkpoint.before,labels).length,1);
  result.graphControls.push({name,rejected:true,restoredWitnesses:1,originalHeapSha256:checkpoint.snapshotSha256});
}
for(const set of ['dispatch-primary','dispatch-repeat']){
  for(const id of ['H02','X01','X03']){
    const folder=join(fresh,set,id), series=await read(join(folder,'series.json'));
    const target=(await read(join(folder,'oracle.json'))).labels, response=await read(join(folder,'response.json'));
    const stages=[];
    for(const i of [series.points.length-2,series.points.length-1]){
      const p=series.points[i],inv=series.listenerInventory.checkpoints[i],buf=await readFile(join(folder,p.path));
      assert.equal(inv.snapshotSha256,sha(buf));
      const raw=JSON.parse(buf),found=observe(raw,inv.before,target);
      stages.push({phase:p.phase,native:inv.before.flatMap(r=>r.entries.map(e=>e.handlerId)),
        labels:target.map(label=>{const w=found.find(v=>v.targetId===label);if(!w)return null;
          return {record:w.dispatch.recordId,fn:w.dispatch.applicationHandlerId,index:w.dispatch.storage.find(e=>e.type==='element').nameOrIndex};})});
    }
    assert.equal(stages[0].native.length,1);
    assert.deepEqual(stages[0].native,stages[1].native);
    if(id==='H02'){
      assert.deepEqual(response,{beforeRelease:[1,1],afterRelease:[0,1]});
      assert.ok(stages[0].labels.every(Boolean));assert.equal(stages[1].labels[0],null);
      const a=stages[0].labels[1],b=stages[1].labels[1];
      assert.equal(a.record,b.record);assert.equal(a.fn,b.fn);assert.notEqual(a.index,b.index);
    }else{
      assert.ok(stages.every(stage=>stage.labels.every(v=>v===null)));
      if(id==='X01')assert.deepEqual(response,{beforeRelease:[1,1],afterRelease:[0,1]});
    }
    result[id==='X03'?'weakOnly':'selectiveRelease'].push({set,id,response,stages});
  }
}
await save(join(out,'guards.json'),result);
console.log(result.withoutAdapter.length,'default/ranked without-adapter pairs;',result.invalidStage.length,'stage guards;',result.graphControls.length,'edge/source guards;',result.selectiveRelease.length+result.weakOnly.length,'holdout controls');
