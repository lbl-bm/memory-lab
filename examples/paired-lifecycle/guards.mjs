import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile,copyFile,link} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {digest} from './score.mjs';
const [destArg,inputs='runs/locked',scores='runs']=process.argv.slice(2);
if(!destArg)throw Error('Usage: guards.mjs NEW_OUTPUT [CAPTURE_PARENT] [SCORE_PARENT]');
const out=resolve(destArg);await mkdir(out);
const json=async p=>JSON.parse(await readFile(p,'utf8')),save=(p,v)=>writeFile(p,JSON.stringify(v)+'\n',{flag:'wx'});
const cli=resolve(scores,'eval-dev/r11/src/cli.mjs'),results=[];
async function exercise(folder,descriptor,kind,expected){
  const dst=join(folder,'out-'+kind);
  const proc=spawnSync(process.execPath,[cli,'candidates','--rank-retention','--series',join(folder,'usual/series.json'),
    '--paired-workflow',descriptor,'--output',dst],{windowsHide:true,encoding:'utf8',timeout:170000});
  assert.ok([0,2].includes(proc.status),proc.stderr);const r=await json(JSON.parse(proc.stdout).resultPath);
  if(expected)assert.equal(r.pairedWorkflow.reason,expected);
  return {status:r.pairedWorkflow.status,reason:r.pairedWorkflow.reason,work:r.pairedWorkflow.work,order:r.retentionRanking.ranked.map(x=>x.nodeId),
    single:r.singleArmOrder,decisions:r.pairedWorkflow.decisions,anomaly:r.retentionRanking.anomalyAssessment.status,transitions:r.pairedWorkflow.transitions};
}
for(const [batch,id] of [['r11-dev-a','D1'],['r11-held-a','H6'],['r11-confirm-a','S3']]){
 const src=resolve(inputs,batch,id),folder=join(out,id);await mkdir(folder);
 const descriptor=await json(join(src,'pair.json')),delta=2**32;
 for(const arm of ['usual','reference']){
  const origin=join(src,arm),dir=join(folder,arm);await mkdir(dir);
  const s=await json(join(origin,'series.json')),p=await json(join(origin,'protocol.json'));
  const stages=[...s.listenerInventory.checkpoints.map((v,i)=>({point:s.points[i],v})),{point:p.ready,v:p.ready}];
  if(arm==='reference')s.rootIds=s.rootIds.map(n=>n+delta);
  for(const {point,v} of stages){
   const source=join(origin,point.path),target=join(dir,point.path);
   if(arm==='usual'){await link(source,target);continue;}
   const h=await json(source),nf=h.snapshot.meta.node_fields,slot=nf.indexOf('id');
   for(let i=slot;i<h.nodes.length;i+=nf.length){h.nodes[i]+=delta;assert.ok(Number.isSafeInteger(h.nodes[i]));}
   const sf=h.snapshot.meta.sample_fields??[],last=sf.indexOf('last_assigned_id');
   if(last>=0)for(let i=last;i<(h.samples??[]).length;i+=sf.length)h.samples[i]+=delta;
   await save(target,h);v.snapshotSha256=digest(await readFile(target));
   for(const roots of [v.before,v.after])for(const root of roots){root.rootId+=delta;for(const e of root.entries)e.handlerId+=delta;}
  }
  if(arm==='usual'){await copyFile(join(origin,'series.json'),join(dir,'series.json'));await copyFile(join(origin,'protocol.json'),join(dir,'protocol.json'));}
  else{await save(join(dir,'series.json'),s);await save(join(dir,'protocol.json'),p);}
  descriptor.arms[arm].seriesSha256=digest(await readFile(join(dir,'series.json')));
  descriptor.arms[arm].protocolSha256=digest(await readFile(join(dir,'protocol.json')));
 }
 const mapped=join(folder,'renumbered.json');await save(mapped,descriptor);
 const normal=await exercise(folder,mapped,'renumbered');
 const split=batch.split('-')[1],stock=(await json(join(scores,'eval-'+split,'results.json'))).sets.find(s=>s.name===batch).rows.find(r=>r.id===id).r11;
 assert.deepEqual(normal.order,stock.order);
 const shift=id=>Number.isSafeInteger(id)?id+delta:id;
 const expectedTransitions=stock.paired.transitions.map(t=>({...t,referenceReceiver:shift(t.referenceReceiver),
   referenceHandler:shift(t.referenceHandler),referenceSuffix:t.referenceSuffix?.map(e=>({...e,sourceId:shift(e.sourceId),targetId:shift(e.targetId)}))??t.referenceSuffix}));
 assert.deepEqual(normal.transitions,expectedTransitions);
 assert.deepEqual(normal.decisions,stock.paired.decisions.map(d=>({...d,referenceReceiver:shift(d.referenceReceiver)})));
 const item={batch,id,syntheticRenumber:delta,transitions:normal.transitions.length,order:normal.order,identicalDecisions:true,invalid:[]};
 for(const [kind,mutate,reason] of [
   ['same-epoch',d=>{d.arms.reference=d.arms.usual;},'arms-share-epoch'],
   ['wrong-reference-digest',d=>{d.arms.reference.seriesSha256='0'.repeat(64);},'artifact-digest-mismatch']]){
   const d=structuredClone(descriptor);mutate(d);const file=join(folder,kind+'.json');await save(file,d);
   const r=await exercise(folder,file,kind,reason);assert.deepEqual(r.order,r.single);assert.equal(r.anomaly,'unknown');
   item.invalid.push({kind,status:r.status,reason:r.reason,originalOrderPreserved:true});
 }
 results.push(item);
}
await save(join(out,'results.json'),results);console.log(JSON.stringify(results));
