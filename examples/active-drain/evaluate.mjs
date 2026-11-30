import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {save,sha} from '../paired-lifecycle/collect.mjs';
import {json,invoke,summarize} from './cli-score.mjs';

const [base='runs',outArg='runs/scored',lockPath='runs/inputs.json']=process.argv.slice(2),lock=await json(lockPath),root=resolve(base),out=resolve(outArg);
const plan=await json('examples/active-drain/plan.json'),rows=[];await mkdir(out,{recursive:true});
function bytesWitness(heap,inv,ids){
 const m=heap.snapshot.meta,n=m.node_fields,e=m.edge_fields,nw=n.length,ew=e.length,ii=n.indexOf('id'),cnt=n.indexOf('edge_count'),et=e.indexOf('type'),key=e.indexOf('name_or_index'),to=e.indexOf('to_node'),types=m.edge_types[et];
 const handlers=new Set(inv.flatMap(o=>o.entries.map(v=>v.handlerId))),links=[],alive=[];
 for(let i=0,at=0;i<heap.nodes.length;i+=nw){const id=heap.nodes[i+ii],end=at+ew*heap.nodes[i+cnt];if(ids.includes(id))alive.push(id);
  if(handlers.has(id))for(let j=at;j<end;j+=ew)if(types[heap.edges[j+et]]==='internal'&&heap.strings[heap.edges[j+key]]==='bound_this'){
    const target=heap.nodes[heap.edges[j+to]+ii];if(ids.includes(target))links.push({handler:id,target,owner:inv.find(o=>o.entries.some(x=>x.handlerId===id)).rootId});}
  at=end;
 }
 return {alive,links};
}
for(const [ix,win] of lock.rows.entries()){
 const dir=join(root,win.rep,win.name),folder=join(out,win.rep,win.name);await mkdir(folder,{recursive:true});
 try{const old=await json(join(folder,'score.json'));assert.equal(old.pair,win.files['pair.json']);rows.push(old);continue;}catch(e){if(e.code!=='ENOENT')throw e;}
 const t=performance.now(),series=await json(join(dir,'usual/series.json')),pair=join(dir,'pair.json'),truth=plan.cases[win.kind];
 const [u,v]=await Promise.all(['usual','reference'].map(s=>json(join(dir,s,'oracle.json'))));const ids=u.labels;
 const labels=[ids.focus,ids.peer],oracleStages=[];
 for(const p of series.points){const bytes=await readFile(join(dir,'usual',p.path));assert.equal(sha(bytes),win.files['usual/'+p.path]);const inv=series.listenerInventory.checkpoints.find(x=>x.phase===p.phase&&x.cycle===p.cycle);
   oracleStages.push(bytesWitness(JSON.parse(bytes),inv.before,labels));}
 for(const s of oracleStages.slice(1)){
   assert.ok(s.links.some(x=>x.target===ids.peer&&x.owner===series.rootIds[0]));
   assert.equal(s.links.some(x=>x.target===ids.focus&&x.owner===series.rootIds[0]),win.kind!=='automatic');
 }
 const local=await json(join(dir,'reference/local.json')),usual=await json(join(dir,'usual/local.json'));
 const count=arm=>arm.stages.map(s=>s.before[0].rows.length);
 const delta=count(usual).at(-1)-count(local).at(-1);
 assert.equal(delta,truth.physical);
 const msg=u.inputs[u.focus]+'|delivery',key=u.primaryKey;
 const correctPrimary=v.observations.slice(2).every(s=>s.primary.length===1&&s.primary[0].key===key&&s.primary[0].body===msg);
 const correctPeer=[u,v].every(q=>q.observations.slice(1).every(s=>s.peer.length===1&&s.peer[0].key===s.peerKey&&s.peer[0].body===q.inputs[q.peer]+'|'+s.peerKey.slice(q.peer.length+1).replace(/\.txt$/,'')));
 const silentUsual=u.observations.every(s=>!s.primary.length);
 assert.equal(Number(correctPrimary&&correctPeer&&silentUsual&&delta===1),truth.qualified);
 if(win.kind==='normal')assert.equal(u.later?.[0]?.body,msg);
 if(win.kind==='delayed')assert.equal(v.later?.[0]?.body,msg);
 if(win.kind==='otherOwner')assert.equal(v.ownerResponse?.[0],u.inputs[u.focus]);
 const scorerMs=performance.now()-t,methods={};
 const names=['r4','r14','guarded','active'],offset=ix%names.length;
 for(const method of [...names.slice(offset),...names.slice(0,offset)]){
   const call=await invoke(method,join(dir,'usual/series.json'),pair,join(folder,method));methods[method]=summarize(call,ids,truth);
 }
 const capture={};
 for(const who of ['usual','reference']){
  const c=await json(join(dir,who,'capture.json')),w=c.localCost,h=c.heapCost,wire=c.destinationCost.wire;
  capture[who]={ms:c.wallMs,actionMs:c.actionMs,snapshotMs:c.snapshotMs,heapBytes:c.heapBytes,savedHeaps:c.heapCount,physicalHeaps:h?.byMethod['HeapProfiler.takeHeapSnapshot'].calls??0,
   collectorPeakKiB:c.nodePeakKiB,browserPeakIndividualKiB:c.browser.maxIndividualPeakKiB,browserSampleKiB:c.browser.sampledTotalKiB,
   localCalls:w.calls,localResponseRows:w.responseRows,localTrafficBytes:w.responseBytes+w.requestBytes+w.eventBytes,
   heapCalls:h?.calls??0,heapTrafficBytes:h?h.responseBytes+h.requestBytes+h.eventBytes:0,destination:{...c.destinationCost,wire:wire?{calls:wire.calls,rows:wire.responseRows,bytes:wire.requestBytes+wire.responseBytes+wire.eventBytes}:null},auditPages:c.independentAuditPages};
 }
 const row={rep:win.rep,family:win.family,kind:win.kind,name:win.name,truth,ids,pair:win.files['pair.json'],series:win.files['usual/series.json'],oracle:{usualCounts:count(usual),refCounts:count(local),stages:oracleStages,correctPrimary,correctPeer,silentUsual,scorerMs,gradingHeapDecodes:series.points.length},capture,methods};
 await save(join(folder,'score.json'),row);rows.push(row);console.log(win.rep,win.name,Object.values(methods).map(x=>[x.status,x.reason??x.attributed??x.statusOfPair??'',x.action?.length??'-'].join('/')).join(' '));
}
await save(join(out,'scores.json'),rows);
