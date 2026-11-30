import {createHash} from 'node:crypto';
import {readFile,realpath,stat,open} from 'node:fs/promises';
import {dirname,resolve,isAbsolute,relative} from 'node:path';
import {buildIncomingIndex,validateSnapshotLayout} from './incoming-index.mjs';
import {checkListenerInventory,observeListenerReceivers} from './listener-witness.mjs';

const sha = bytes=>createHash('sha256').update(bytes).digest('hex');
const key = (...parts)=>JSON.stringify(parts);
const same = (a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digest = s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const need = (ok,reason)=>{if(!ok)throw Error(reason);};
const canonicalSite = s=>s&&[s.sha256,s.line,s.column];
export const pairLimits={heapMiB:64,totalMiB:512,owners:4,entriesPerOwner:256,timeoutMs:90000,maxRssKiB:768*1024};
async function confined(root,anchor,file){
  need(typeof file==='string'&&file.length>0&&!isAbsolute(file),'invalid-relative-artifact');
  const path=await realpath(resolve(anchor,file)),rel=relative(root,path);
  need(rel&&!rel.startsWith('..')&&!isAbsolute(rel),'artifact-outside-pair');
  return path;
}
async function readBound(path,expected,limit){
  const info=await stat(path);need(info.isFile()&&info.size<=limit,'artifact-size-limit');
  const bytes=await readFile(path);need(bytes.length<=limit&&(!expected||sha(bytes)===expected),'artifact-digest-mismatch');
  return {data:JSON.parse(bytes.toString('utf8')),bytes:bytes.length};
}
async function armSpec(root,descriptor,meter){
  need(digest(descriptor?.seriesSha256)&&digest(descriptor?.protocolSha256),'missing-arm-digest');
  const seriesPath=await confined(root,root,descriptor.series),protocolPath=await confined(root,root,descriptor.protocol);
  const seriesFile=await readBound(seriesPath,descriptor.seriesSha256,4*1024**2);
  const protocolFile=await readBound(protocolPath,descriptor.protocolSha256,4*1024**2);
  const series=seriesFile.data,p=protocolFile.data;
  if(meter)meter.work.descriptorBytes=(meter.work.descriptorBytes??0)+seriesFile.bytes+protocolFile.bytes;
  need(series?.identity?.kind==='same-isolate'&&series.identity.asserted===true&&p.epochId===series.identity.epochId&&typeof p.epochId==='string'&&p.epochId.length>0,'unbound-arm-epoch');
  need(p.version===1&&digest(p.documentSha256)&&Array.isArray(p.scriptDigests)&&p.scriptDigests.length>0&&p.scriptDigests.length<=32&&p.scriptDigests.every(digest)&&p.build===sha(key(p.documentSha256,...p.scriptDigests)),'invalid-build-binding');
  const scopes=p.scopeKeys;
  need(Array.isArray(scopes)&&scopes.length>0&&scopes.length<=pairLimits.owners&&scopes.every(s=>typeof s==='string'&&s.length>0&&s.length<=256)&&new Set(scopes).size===scopes.length,'nonunique-scope');
  need(Array.isArray(series.rootIds)&&series.rootIds.length===scopes.length,'unbound-owners');
  need(Array.isArray(series.points)&&same(series.points.map(s=>[s.phase,s.cycle]),[['baseline',0],['back',1],['back',2],['back',3],['followup',3]]),'unmatched-checkpoints');
  need(series.points.every(s=>s.epochId===p.epochId)&&p.ready?.phase==='ready'&&p.ready.cycle===0,'unbound-ready-point');
  const inv=series.listenerInventory;
  need(inv&&Array.isArray(inv.checkpoints)&&inv.checkpoints.length===5,'missing-inventory');
  const stages=[inv.checkpoints[0],p.ready,...inv.checkpoints.slice(1)];
  const points=[series.points[0],p.ready,...series.points.slice(1)];
  const problem=checkListenerInventory({...inv,checkpoints:stages},series.identity,series.rootIds,points);
  need(!problem,problem);
  for(const stage of stages){
    need(stage.before.length===scopes.length&&same(stage.before.map(r=>r.rootId),series.rootIds),'owner-order-mismatch');
    for(const owner of stage.before){
      need(owner.entries.length<=pairLimits.entriesPerOwner,'inventory-limit');
      for(const e of owner.entries)if(e.site!==null){
        need(e.site&&p.scriptDigests.includes(e.site.sha256)&&Number.isSafeInteger(e.site.line)&&e.site.line>=0&&Number.isSafeInteger(e.site.column)&&e.site.column>=0,'unbound-source-location');
      }
    }
  }
  need(new Set(stages.map(s=>s.snapshotSha256)).size===stages.length,'reused-checkpoint-bytes');
  return {seriesPath,series,p,stages,points,profile:inv.profile};
}

export function guardWorkflow(operation,a,b){
  if(typeof operation?.selector!=='string'||typeof operation.region!=='string'||!a.p.scopeKeys.includes(operation.scope))return 'undeclared-action-scope';
  if(a.p.epochId===b.p.epochId)return 'arms-share-epoch';
  if(a.p.build!==b.p.build||!same(a.p.scriptDigests,b.p.scriptDigests)||!same(a.profile,b.profile))return 'build-or-engine-mismatch';
  if(a.p.route!==b.p.route||!same(a.p.scopeKeys,b.p.scopeKeys)||!same(a.p.common,b.p.common))return 'workflow-or-scope-mismatch';
  if(!Array.isArray(a.p.common)||a.p.common.length<3||!a.p.common.every(s=>typeof s==='string'&&s.length))return 'missing-ordinary-workflow';
  if(!same(a.p.pre,b.p.pre)||!a.p.pre?.value||a.p.pre.attachment!=='1'||a.p.pre.closed!==''||!Number.isInteger(a.p.pre.side)||a.p.pre.side<0)return 'pre-action-behavior-mismatch';
  if(a.p.pre.main!==1)return 'multiple-or-missing-scoped-consumers';
  const action=b.p.action;
  if(a.p.action!==null||action?.selector!==operation.selector||action?.scope!==operation.scope||action?.region!==operation.region)return 'wrong-or-missing-public-action';
  if(action.completion!=='done'||action.remaining!=='0'||a.p.beforeClose!=='1'||b.p.beforeClose!=='0')return 'public-release-not-observed-complete';
  if(![a,b].every(arm=>Array.isArray(arm.p.post)&&arm.p.post.length===4&&arm.p.post.every(s=>s.main===0&&s.closed==='settled'&&s.side===arm.p.pre.side)))return 'ordinary-scope-still-open-or-unsettled';
  if(!same(a.p.post,b.p.post))return 'post-action-behavior-mismatch';
  return null;
}
function stageRows(heap,roots,scopeKeys,meter){
  // Inventory all typed receiver paths in the declared event scopes. Evaluation IDs never select a path.
  const observations=observeListenerReceivers(heap,roots,{has:()=>true},meter);
  need(!observations.reason,observations.reason);
  const witnesses=new Map();
  for(const w of observations.witnesses.values()){
    const r=w.registration;witnesses.set(key(r.rootId,r.eventType,r.capture,r.originalHandlerId),w);
  }
  return roots.flatMap((root,i)=>root.entries.map(entry=>{
    const w=witnesses.get(key(root.rootId,entry.type,entry.capture,entry.handlerId));
    const signature=key(scopeKeys[i],entry.type,entry.capture,canonicalSite(entry.site));
    return {scope:scopeKeys[i],type:entry.type,capture:entry.capture,site:entry.site,signature,handler:entry.handlerId,
      receiver:w?.targetId??null,shape:w?.suffix.map(e=>[e.type,e.nameOrIndex])??null,suffix:w?.suffix??null};
  }));
}
async function guardColdHeader(file, meter, stage) {
  if (meter?.work.mode !== 'cold') return;
  const handle = await open(file, 'r');
  try {
    const bytes = Buffer.alloc(65536);
    const {bytesRead} = await handle.read(bytes,0,bytes.length,0);
    meter.work.headersReadBytes += bytesRead;
    // Header is a rejection hint only. The full digest and flat arrays are verified before using any row.
    const head = bytes.toString('utf8',0,bytesRead).split('"nodes"')[0];
    const n = Number(head.match(/"node_count"\s*:\s*(\d+)/)?.[1]),
      e = Number(head.match(/"edge_count"\s*:\s*(\d+)/)?.[1]);
    if (Number.isSafeInteger(n) && Number.isSafeInteger(e)) {
      meter.work.lastHeader={...stage,nodes:n,edges:e,minimumValidationRows:n+e};
      meter.room(n+e);
    }
  } finally { await handle.close(); }
}
async function readStages(root,arm,work,meter){
  const stages=[],seen=new Set();
  for(const [i,s] of arm.stages.entries()){
    const file=await confined(root,dirname(arm.seriesPath),arm.points[i].path);
    need(!seen.has(file),'reused-checkpoint-path');seen.add(file);
    await guardColdHeader(file,meter,{phase:arm.points[i].phase,cycle:arm.points[i].cycle});
    const {data,bytes}=await readBound(file,s.snapshotSha256,Math.min(pairLimits.heapMiB*1024**2,pairLimits.totalMiB*1024**2-work.bytes));
    work.bytes+=bytes;work.heaps++;
    if (meter) {
      meter.work.parsedBytes+=bytes;
      const n=data.nodes.length/data.snapshot.meta.node_fields.length,e=data.edges.length/data.snapshot.meta.edge_fields.length;
      need(Number.isSafeInteger(n)&&n>=0&&Number.isSafeInteger(e)&&e>=0,'invalid-flat-graph');
      const entries=s.before.reduce((v,r)=>v+r.entries.length,0);
      // Validator reads each edge once, then builds the reverse index. Count its source array writes,
      // incoming prefix/cursor, the additional registered-handler directory and inventories too.
      const cells={nodeRows:2*n,edgeValidationRows:e,reverseIndexRows:0,otherIndexRows:data.strings.length,registrationRows:3*entries+s.before.length};
      meter.work.stockReverseIndexAdditionalRows=(meter.work.stockReverseIndexAdditionalRows??0)+(2*n+2*e);
      meter.room(Object.values(cells).reduce((a,b)=>a+b,0));
      for(const [field,count] of Object.entries(cells))meter.add(field,count);
    }
    if(meter)validateSnapshotLayout(data); else buildIncomingIndex(data); // Identical validation. Receiver queries only use outgoing rows.
    stages.push(stageRows(data,s.before,arm.p.scopeKeys,meter));
    if(meter)meter.work.verifiedHeaps++;
    await new Promise(done=>setImmediate(done));global.gc?.();
  }
  return stages;
}
function localIdentity(a,b){
  return a.handler===b.handler&&a.signature===b.signature&&a.receiver===b.receiver&&same(a.suffix,b.suffix);
}
function transition(rows,pre){
  const compatible=rows.filter(r=>r.scope===pre.scope&&r.type===pre.type&&r.capture===pre.capture);
  if(compatible.some(r=>!r.site))return 'unmapped-source';
  const matches=compatible.filter(r=>r.signature===pre.signature);
  if(!matches.length)return 'absent-at-owner';
  if(matches.length===1&&localIdentity(pre,matches[0]))return 'same-registration-and-receiver';
  return 'replaced-or-ambiguous';
}
const persistent = a=>a.every(s=>s==='same-registration-and-receiver');
const absent = a=>a.every(s=>s==='absent-at-owner');
const groupBy=(rows,k)=>{
  const m=new Map();for(const r of rows){const v=k(r);if(!m.has(v))m.set(v,[]);m.get(v).push(r);}return m;
};

// IDs below are meaningful inside one arm. Only source/scope motifs cross arms.
export function compareRegistrations(usual,reference,scope,selectedIds){
  const readyA=usual[1],readyB=reference[1],manifest=rows=>rows.map(r=>key(r.signature,r.shape)).sort();
  if(!same(manifest(usual[0]),manifest(reference[0]))||!same(manifest(readyA),manifest(readyB)))return {status:'unknown',reason:'pre-action-registration-patterns-differ',transitions:[],decisions:[]};
  const peersA=groupBy(readyA,r=>r.signature),peersB=groupBy(readyB,r=>r.signature),transitions=[];
  for(const a of readyA){
    if(a.receiver===null)continue;
    const others=peersB.get(a.signature)??[],b=others[0];
    const record={scope:a.scope,event:a.type,capture:a.capture,site:a.site,shape:a.shape,usualReceiver:a.receiver,usualHandler:a.handler,
      usualSuffix:a.suffix,referenceReceiver:null,referenceHandler:null,referenceSuffix:null};
    if(!a.site||peersA.get(a.signature).length!==1||others.length!==1||!b||b.receiver===null||!same(a.shape,b.shape)){
      transitions.push({...record,status:'unmapped-or-ambiguous'});continue;
    }
    const stableNew=!usual[0].some(r=>r.signature===a.signature)&&!reference[0].some(r=>r.signature===b.signature);
    const left=usual.slice(2).map(rows=>transition(rows,a)),right=reference.slice(2).map(rows=>transition(rows,b));
    const status=persistent(left)&&absent(right)?'usual-persists-reference-path-absent':
      persistent(left)&&persistent(right)?'both-persist':absent(left)&&absent(right)?'both-paths-absent':'changed-or-incomplete';
    transitions.push({...record,referenceReceiver:b.receiver,referenceHandler:b.handler,referenceSuffix:b.suffix,newAtReady:stableNew,usual:left,reference:right,status});
  }
  const byObject=groupBy(transitions,t=>t.usualReceiver),inverse=groupBy(transitions.filter(t=>t.referenceReceiver!==null),t=>t.referenceReceiver);
  const decisions=[];
  for(const [id,all] of byObject){
    const scoped=all.filter(t=>t.scope===scope);if(!scoped.length)continue;
    const counterparts=new Set(scoped.map(t=>t.referenceReceiver)),ref=scoped[0].referenceReceiver;
    const sameRef=(inverse.get(ref)??[]).every(t=>t.usualReceiver===id);
    const other=all.filter(t=>t.scope!==scope&&(t.usual?.at(-1)==='same-registration-and-receiver'||
      t.reference?.at(-1)==='same-registration-and-receiver'));
    // A new out-of-scope holder after ready is evidence too, including a rebind.
    const otherLive=usual.slice(2).some(rows=>rows.some(r=>r.scope!==scope&&r.receiver===id))||
      reference.slice(2).some(rows=>rows.some(r=>r.scope!==scope&&r.receiver===ref&&ref!==null));
    let reason=null;
    if(counterparts.has(null)||counterparts.size!==1||!sameRef||all.some(t=>t.status==='unmapped-or-ambiguous'))reason='ambiguous-receiver-mapping';
    else if(other.length||otherLive)reason='other-observed-owner-live';
    else if(scoped.some(t=>!t.newAtReady||t.status!=='usual-persists-reference-path-absent'))reason='missing-complete-path-contrast';
    else if(reference.slice(2).some(rows=>rows.some(r=>r.scope===scope&&r.receiver===ref)))reason='reference-receiver-reregistered';
    else if(transitions.some(t=>t.scope===scope&&t.usualReceiver!==id&&t.status==='both-persist'))reason='another-scoped-consumer-persists';
    else if(!selectedIds.has(id))reason='outside-r4-selection';
    decisions.push({usualReceiver:id,referenceReceiver:counterparts.size===1?ref:null,selected:selectedIds.has(id),status:reason?'unknown':'scoped-path-contrast',
      reason,originalScopedPaths:scoped.length,otherObservedPaths:other.length,otherOwnerLive:otherLive});
  }
  return {status:'compared',reason:null,transitions,decisions};
}
export async function comparePair(seriesPath,pairPath,selectedIds,meter){
  const work={heaps:0,bytes:0};const start=performance.now();
  const done=data=>({...data,work:{...work,ms:Math.round(performance.now()-start)},limits:pairLimits,
    interpretation:'Observations cover declared event owners and checkpoints. A missing registration at one owner permits other holders. Pairing and completion are caller-collected public observations. Business lifetime and causality remain unknown.'});
  try{
    const real=await realpath(pairPath),root=dirname(real);
    const pairFile=await readBound(real,null,1024**2),pair=pairFile.data;
    if(meter)meter.work.descriptorBytes=pairFile.bytes;
    need(pair.version===1&&pair.arms?.usual&&pair.arms?.reference,'unsupported-pair-format');
    const a=await armSpec(root,pair.arms.usual,meter),b=await armSpec(root,pair.arms.reference,meter);
    need(a.seriesPath===await realpath(seriesPath),'ordinary-series-mismatch');
    const guard=guardWorkflow(pair.operation,a,b);
    if(guard)return done({status:'unknown',reason:guard,transitions:[],decisions:[]});
    if(meter?.work.mode==='cold') {
      // The reference mounted checkpoint is genuinely extra even if ordinary census indices were all reusable.
      const file=await confined(root,dirname(b.seriesPath),b.points[1].path);
      await guardColdHeader(file,meter,{arm:'reference',phase:'ready',cycle:0});
    }
    const left=await readStages(root,a,work,meter),right=await readStages(root,b,work,meter);
    return done({...compareRegistrations(left,right,pair.operation.scope,selectedIds),operation:pair.operation,
      coordinates:{usualEpoch:a.p.epochId,referenceEpoch:b.p.epochId,localIdsOnly:true},checkpoints:['ready','back-1','back-2','back-3','followup-3']});
  }catch(e){return done({status:'unknown',reason:e.message,transitions:[],decisions:[]});}
}
export function prioritizePair(r4,comparison){
  const old=r4.ranked, chosen=new Set(comparison.decisions.filter(x=>x.status==='scoped-path-contrast').map(x=>x.usualReceiver));
  if(!chosen.size)return r4;
  const leads=[...old,...r4.unranked].filter(r=>chosen.has(r.nodeId)).sort((a,b)=>a.nodeId-b.nodeId).map(r=>{
    const {reason,...row}=r;
    return {...row,singleArmRank:r.rank??null,singleArmReason:reason??null,growthBasis:'paired-public-action',status:'persistent-retention-lead'};
  });
  const ranked=[...leads,...old.filter(r=>!chosen.has(r.nodeId))].map((r,i)=>({...r,rank:i+1}));
  return {...r4,status:'leads-found',ranked,unranked:r4.unranked.filter(r=>!chosen.has(r.nodeId))};
}
