import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join,resolve,relative,dirname} from 'node:path';
import {sha} from '../paired-lifecycle/collect.mjs';
import {objectTier} from '../active-drain/cli-score.mjs';
export const json=async p=>JSON.parse(await readFile(p)),hash=x=>sha(JSON.stringify(x));
export const legacy=resolve('../memory-lab-active-drain'),archivedR4=resolve('../memory-lab-action-attribution/configs/r14-engines/r4');
const config={r4:[archivedR4,null],r19:[legacy,'--active-release'],fixed:[resolve('.'),'--active-release'],exchange:[resolve('.'),'--four-seat-release'],ordinary:[resolve('.'),null]};
export async function invoke(method,series,pair,out){
 await mkdir(out,{recursive:true});
 const [engine,flag]=config[method],args=[join(engine,'src/cli.mjs'),'candidates','--series',resolve(series),'--output',resolve(out),'--rank-retention'];
 if(flag)args.push(flag,resolve(pair));
 const start=performance.now(),p=spawnSync(process.execPath,args,{windowsHide:true,encoding:'utf8',timeout:90000}),ms=performance.now()-start;
 if(![0,2].includes(p.status))return {status:'failed',ms,code:p.status,error:(p.stderr||p.stdout||p.error?.message||'').slice(0,1600)};
 let c=JSON.parse(p.stdout),bytes=await readFile(c.resultPath);
 return {status:'produced',ms,code:p.status,sha256:sha(bytes),file:relative(resolve('.'),c.resultPath).replaceAll('\\','/'),raw:JSON.parse(bytes)};
}
export const cuts=[1,3,10],sum=xs=>xs.reduce((n,x)=>n+x,0);
const tier=r=>JSON.stringify(objectTier(r));
export function metrics(rows,targets){
 const add=targets.map(id=>{const i=rows.findIndex(r=>r.id===id);if(i<0)return {id,rank:null,tie:null};let a=i,b=i;
   while(a&&rows[a-1].tier===rows[i].tier)a--;while(b+1<rows.length&&rows[b+1].tier===rows[i].tier)b++;
   return {id,rank:i+1,tie:[a+1,b+1]};});
 return {n:targets.length,targets:add,hits:cuts.map(k=>add.filter(r=>r.tie&&r.tie[1]<=k).length),rr:sum(add.map(r=>r.tie?1/r.tie[1]:0)),
   mrr:targets.length?sum(add.map(r=>r.tie?1/r.tie[1]:0))/targets.length:null,
   nonTarget:cuts.map(k=>rows.slice(0,k).filter(r=>!targets.includes(r.id)).length),firstConservative:Math.min(...add.filter(x=>x.tie).map(x=>x.tie[1]),Infinity)};
}
function pathKey(p){return hash([p.declaredRootId,p.edges.map(e=>[e.source.id,e.type,e.nameOrIndex,e.target.id])]);}
export function summarize(call,oracle){
 const {raw:r,...base}=call;if(!r)return base;
 const rank=r.retentionRanking,objects=rank.ranked.map(x=>({id:x.nodeId,tier:tier(x)})),a=r.activeRelease,e=r.pairedEntry,p=r.pairedWorkflow,action=a?.leads.map(x=>({id:x.usualReceiver,tier:1}))??null;
 const selection=r.groups.flatMap(g=>g.instances.map(i=>({id:i.nodeId,family:g.familyKey}))),checks=a?.review??[],paths=[];
 for(const g of r.groups)for(const o of g.instances){const path=o.path?.path??o.path?.witnessPath;if(path)paths.push({id:o.nodeId,key:pathKey(path)});}
 return {...base,workerMs:r.resources.elapsedMs,rssKiB:r.resources.maxRssKiB,rankHash:hash(rank),selectionHash:hash(selection.map(i=>i.id).sort((a,b)=>a-b)),
  selection,objectOrder:objects,ranked:objects.length,objectScore:metrics(objects,oracle.anomaly),actionScore:action?metrics(action,oracle.qualified):null,
  actionIds:action?.map(x=>x.id)??null,focus:oracle.focus,focusSelected:selection.some(x=>x.id===oracle.focus),
  normalActionLeads:action?.filter(x=>!oracle.anomaly.includes(x.id)).length??null,anomalyAssessment:rank.anomalyAssessment.status,
  literalPaths:paths,expanded:{records:checks.length,required:checks.filter(x=>x.requiresReview).length,requiredNonAnomaly:checks.filter(x=>x.requiresReview&&!oracle.anomaly.includes(x.receiver)).length,
   requiredNonQualified:checks.filter(x=>x.requiresReview&&!oracle.qualified.includes(x.receiver)).length,nonAnomalyLiteral:paths.filter(x=>!oracle.anomaly.includes(x.id)).length},
  evidence:{qualifiedSink:!!a?.destination,reason:a?.reason??null,localStatus:p?.status??null,finalStatus:a?.status??null,localTransitions:p?.transitions.map(t=>[t.usualReceiver,t.actionEvidence?.outcome])??null},
  work:e?.work??{literalEdges:r.completeness.examinedEdges,totalGraphWork:r.completeness.examinedEdges},ordinaryIO:e?.ordinaryPreprocessing??null,
  groups:r.groups.length,perGroup:Math.max(0,...r.groups.map(g=>g.instances.length)),exchange:e?{status:e.status,reason:e.reason,added:e.added,displaced:e.displaced,donor:e.donor??null,
   recipient:e.recipient??null,changes:e.changes??[],preselection:e.preselection??null,charged:e.exchangeCharged??0}:null};
}
export function delta(old,now,oracle){
 const was=new Map(old.selection.map(i=>[i.id,i.family])),next=new Map(now.selection.map(i=>[i.id,i.family]));
 const before=new Map(old.literalPaths.map(x=>[x.key,x])),after=new Map(now.literalPaths.map(x=>[x.key,x]));
 const record=(id,family)=>({id,family,oldObject:metrics(old.objectOrder,[id]).targets[0],newObject:metrics(now.objectOrder,[id]).targets[0],trueAnomaly:oracle.anomaly.includes(id),
   qualifiedAction:oracle.qualified.includes(id),oldPath:old.literalPaths.some(x=>x.id===id),newPath:now.literalPaths.some(x=>x.id===id)});
 const added=[...next].filter(([id])=>!was.has(id)).map(([id,f])=>record(id,f)),displaced=[...was].filter(([id])=>!next.has(id)).map(([id,f])=>record(id,f));
 const entered=[...after].filter(([k])=>!before.has(k)).map(x=>x[1]),left=[...before].filter(([k])=>!after.has(k)).map(x=>x[1]);
 return {added,displaced,pathEntered:entered,pathLeft:left,normalPathEntered:entered.filter(x=>!oracle.anomaly.includes(x.id)).length,normalPathLeft:left.filter(x=>!oracle.anomaly.includes(x.id)).length,
  localRequiredChange:now.expanded.required-old.expanded.required,identicalRanking:now.rankHash===old.rankHash,exchangeAuditRows:added.length+displaced.length,
  historyHitsLost:oracle.anomaly.filter(id=>old.objectOrder.some(x=>x.id===id)&&!now.objectOrder.some(x=>x.id===id))};
}
function rawGraph(heap){
 const m=heap.snapshot.meta,n=m.node_fields,e=m.edge_fields,nw=n.length,ew=e.length,ni=n.indexOf('id'),ec=n.indexOf('edge_count'),et=e.indexOf('type'),en=e.indexOf('name_or_index'),to=e.indexOf('to_node');
 const types=m.edge_types[et],offsets=new Map(),starts=new Uint32Array(heap.snapshot.node_count+1);
 for(let i=0;i<heap.snapshot.node_count;i++){offsets.set(heap.nodes[i*nw+ni],i);starts[i+1]=starts[i]+heap.nodes[i*nw+ec];}
 return {slots(id,kind='property'){const j=offsets.get(id),v={};if(j===undefined)return v;
   for(let k=starts[j]*ew;k<starts[j+1]*ew;k+=ew)if(types[heap.edges[k+et]]===kind){const name=heap.strings[heap.edges[k+en]],dest=heap.nodes[heap.edges[k+to]+ni];if(name!=='__proto__')v[name]=dest;}
   return v;},has:id=>offsets.has(id)};
}
export async function newOracle(dir,win,truth){
 const u=await json(join(dir,'usual/oracle.json')),v=await json(join(dir,'reference/oracle.json')),s=await json(join(dir,'usual/series.json')),focus=u.labels.focus,peer=u.labels.peer;
 const usualLocal=await json(join(dir,'usual/local.json')),refLocal=await json(join(dir,'reference/local.json')),counts=l=>l.stages.map(st=>st.before[0].rows.length);
 const cu=counts(usualLocal),cr=counts(refLocal),physical=cu.at(-1)-cr.at(-1);assert.equal(physical,truth.physical);
 const received=v.observations.slice(2).every(st=>st.primary.length===1&&st.primary[0].key===v.primaryKey&&st.primary[0].body===v.inputs[v.focus]+'|delivery');
 const sibling=[u,v].every(q=>q.observations.slice(1).every(st=>st.peer.length===1&&st.peer[0].key===st.peerKey&&st.peer[0].body===q.inputs[q.peer]+'|'+st.peerKey.slice(q.peer.length+1)));
 const qualified=!!physical&&received&&sibling&&u.observations.every(st=>st.primary.length===0);assert.equal(Number(qualified),truth.qualified);
 if(['normal','pressure','pressureClean'].includes(win.kind))assert.equal(u.later[0].body,u.inputs[u.focus]+'|delivery');
 if(win.kind==='otherOwner')assert.deepEqual(v.ownerResponse,[u.inputs[u.focus]]);
 const stress=['pressure','pressureClean'].includes(win.kind),stages=[],all=[];
 if(stress)for(const q of [u,v])for(let i=0;i<20;i++)assert.deepEqual(q.externalAck[i],[{key:'closed-'+i,body:q.inputs[q.focus]+'|ack-'+i}]);
 const started=performance.now();let bytes=0;
 for(const [j,p] of s.points.entries()){
   const buf=await readFile(join(dir,'usual',p.path));bytes+=buf.length;assert.equal(sha(buf),win.files['usual/'+p.path]);const g=rawGraph(JSON.parse(buf));
   const inv=s.listenerInventory.checkpoints[j].before[0].entries,receivers=inv.map(fn=>g.slots(fn.handlerId,'internal').bound_this);
   if(j>0){assert.ok(receivers.includes(peer));assert.equal(receivers.includes(focus),win.kind!=='automatic');}
   const victims=[];if(stress){const lanes=g.slots(u.backlogRoot);assert.equal(Object.keys(lanes).length,20);
     for(let i=0;i<20;i++){const values=g.slots(lanes['lane'+i]);const id=values.ack??null;
       assert.equal(!!id,j>=1&&win.kind==='pressure');assert.equal(Object.keys(values).length,Number(!!id)+Math.min(Math.max(j-1,0),2)*(4+i));
       if(id)victims.push(id);}
     if(j===1)all.push(...victims);if(j>1)assert.deepEqual(victims,all);}
   stages.push({stage:p.phase,cycle:p.cycle,receivers,victims});
 }
 assert.equal(all.length,truth.independentAnomalies??0);
 return {focus,peer,qualified:qualified?[focus]:[],anomaly:[...(truth.focusAnomaly?[focus]:[]),...all],victims:all,physical:truth.physical,qualifiedExternal:qualified,
  actualDelivery:received,sibling,usualCounts:cu,referenceCounts:cr,stages,grader:{heapDecodes:5,bytes,ms:performance.now()-started}};
}
