import {createHash} from 'node:crypto';
import {readFile,stat,realpath} from 'node:fs/promises';
import {dirname,relative,resolve,isAbsolute} from 'node:path';
import {checkListenerInventory,observeListenerReceivers} from './listener-witness.mjs';
import {guardWorkflow} from './paired-workflow.mjs';
import {attributeAction} from './action-attribution.mjs';
import {admissiblePage,admittedHeader,unavailable} from './observation-capability.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const key=v=>JSON.stringify(v),same=(a,b)=>key(a)===key(b),dig=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const need=(ok,why)=>{if(!ok)throw Error(why);};
const phases=[['baseline',0],['ready',0],['back',1],['back',2],['back',3],['followup',3]];
const site=s=>s?[s.sha256,s.line,s.column]:null;
const motif=(r,scope)=>key([scope,r.type,r.capture,site(r.site)]);
const sig=(r,scope)=>key([motif(r,scope),r.once,r.passive]);
const ordered=xs=>xs.slice().sort();
const allowedMethods=new Set(['Debugger.enable','Debugger.getScriptSource','Runtime.getIsolateId','Target.getTargetInfo','Browser.getVersion','Runtime.evaluate','DOM.describeNode','DOMDebugger.getEventListeners','Runtime.releaseObjectGroup']);
const unknown=(reason)=>({status:'unknown',reason,transitions:[],decisions:[]});
export function localMeter(){
 const work={mode:'local-reference',limit:200000,charged:0,descriptorBytes:0,inventoryRows:0,captureCalls:0,captureResponseRows:0,nativePreflightRows:0,
  writerOperations:0,writerOwners:0,indexProbes:0,slotEdges:0,familyLookups:0,selectionRowAllowance:0,checkpointComparisons:0};
 return {work,add(field,n){need(Number.isSafeInteger(n)&&n>=0&&Number.isSafeInteger(work[field]),'invalid-work-counter');
  if(work.charged+n>=work.limit){work.denied={field,requested:n,previous:work.charged,observedAtCollection:['captureCalls','captureResponseRows','nativePreflightRows'].includes(field)};throw Error('local-graph-budget');}if(['indexProbes','slotEdges'].includes(field))need(work.indexProbes+work.slotEdges+n<=12000,'usual-suffix-budget');
  work[field]+=n;work.charged+=n;}};
}
async function bound(path,hash,meter){
 const info=await stat(path);need(info.isFile()&&info.size<=2097152,'artifact-size-limit');
 const bytes=await readFile(path);meter.work.descriptorBytes+=bytes.length;need(bytes.length<=2097152&&(!hash||sha(bytes)===hash),'artifact-digest-mismatch');return JSON.parse(bytes);
}
async function member(root,f){
 need(typeof f==='string'&&!isAbsolute(f),'invalid-relative-artifact');const p=await realpath(resolve(root,f)),rel=relative(root,p);need(rel&&!rel.startsWith('..')&&!isAbsolute(rel),'artifact-outside-pair');return p;
}
function validateReceipt(local,p,run,arm,meter){
 const b=local.binding,header=local.observer;
 need(b&&admittedHeader(header,p,b)&&header.run===run&&!header.reason,header?.reason??unavailable);
 const w=header.writerWork;need(w&&Number.isSafeInteger(w.writes)&&w.writes>=0&&w.writes<=2048&&Number.isSafeInteger(w.owners)&&w.owners>=0&&w.owners<=256,'bounded-writer-evidence-unavailable');
 meter.add('writerOperations',w.writes);meter.add('writerOwners',w.owners);
 need(local.version===1&&local.run===run&&local.arm===arm&&b?.epoch===p.epochId&&typeof b.target==='string'&&b.target&&typeof b.isolate==='string'&&b.isolate,'unbound-session');
 need(local.build===p.build&&p.build===sha(key([p.documentSha256,...p.scriptDigests]))&&p.scriptDigests.every(dig)&&dig(p.documentSha256)&&local.route===p.route&&same(local.scopeKeys,p.scopeKeys),'unbound-source-or-route');
 need(local.scopeKeys.length>=1&&local.scopeKeys.length<=4&&new Set(local.scopeKeys).size===local.scopeKeys.length,'invalid-scope-set');
 need(local.stages?.length===6,'missing-checkpoint');
 const cost=local.cost;need(cost?.kind===(arm==='reference'?'reference':'usual-local')&&cost.responses===cost.calls&&Object.keys(cost.byMethod).every(m=>allowedMethods.has(m)),'unverified-probe-method');
 const stats=Object.values(cost.byMethod);
 for(const k of ['calls','responses','responseBytes','requestBytes','responseRows']){
  need(Number.isSafeInteger(cost[k])&&cost[k]>=0&&stats.reduce((n,m)=>n+m[k],0)===cost[k],'inconsistent-capture-cost');
 }
 meter.add('captureCalls',cost.calls);meter.add('captureResponseRows',cost.responseRows);meter.add('nativePreflightRows',cost.enumerationRows);
 let prior=null,ids,allCount=0,detailRows=0,ownersSeen=0;
 for(const [i,s] of local.stages.entries()){
  const {digest,...frame}=s;need(s.run===run&&s.epochId===b.epoch&&s.seq===i&&s.prior===prior&&sha(key(frame))===digest,'invalid-checkpoint-chain');prior=digest;
  need(same([s.phase,s.cycle],phases[i])&&(arm==='reference'?s.usualHeapSha256===null:dig(s.usualHeapSha256)),'incorrect-checkpoint-origin');
  need(Array.isArray(s.before)&&s.before.length===local.scopeKeys.length&&Array.isArray(s.after)&&s.after.length===s.before.length,'missing-owner-page');
  for(const page of [s.before,s.after])for(const [j,o] of page.entries()){
   need(o.complete===true,o.reason??unavailable);
   need(admissiblePage(o.observation,o.owner,o.rows,header.token),'independent-owner-census-disagrees');
   need(o.scope===local.scopeKeys[j]&&Number.isSafeInteger(o.owner)&&o.owner>0&&Number.isSafeInteger(o.count)&&o.count>=0,'invalid-owner-page');
   allCount+=o.count;ownersSeen++;meter.add('inventoryRows',1+o.rows.length);
   need(o.complete===true&&o.count<=32&&o.rows.length===o.count,o.reason??'incomplete-owner-page');detailRows+=o.rows.length;
   for(const r of o.rows)need(typeof r.type==='string'&&r.type&&typeof r.capture==='boolean'&&typeof r.once==='boolean'&&typeof r.passive==='boolean'&&
    (r.site===null||(p.scriptDigests.includes(r.site.sha256)&&Number.isInteger(r.site.line)&&r.site.line>=0&&Number.isInteger(r.site.column)&&r.site.column>=0)),'invalid-source-registration');
  }
  need(same(s.before,s.after),'owner-changed-during-stage');
  const current=s.before.map(o=>o.owner);need(new Set(current).size===current.length&&(!ids||same(current,ids)),'unstable-owner');ids=current;
 }
 need(local.finalDigest===prior&&cost.enumerationRows===allCount&&cost.listenerRows===detailRows&&cost.byMethod['Runtime.releaseObjectGroup']?.calls===ownersSeen&&
   cost.census?.checks===ownersSeen&&cost.census.calls===3*ownersSeen&&cost.byMethod['DOMDebugger.getEventListeners']?.calls===ownersSeen,'incomplete-cost-or-handle-release');
}
function flat(owners){return owners.flatMap(o=>o.rows.map(r=>({...r,scope:o.scope,m:motif(r,o.scope),k:sig(r,o.scope)})));}
export async function prepareLocal(seriesPath,pairPath,series,meter){
 try{
  const real=await realpath(pairPath),root=dirname(real),pair=await bound(real,null,meter);
  need(pair.version==='local-release/1'&&typeof pair.run==='string'&&pair.run.length>=12&&pair.arms?.usual&&pair.arms.reference,'unsupported-local-format');
  const arms={};
  for(const arm of ['usual','reference']){
   const d=pair.arms[arm];need(dig(d.protocolSha256)&&dig(d.localSha256),'missing-digest');
   need(arm==='usual'||!('series' in d)&&!('seriesSha256' in d),'reference-full-input-not-allowed');
   const p=await bound(await member(root,d.protocol),d.protocolSha256,meter),l=await bound(await member(root,d.local),d.localSha256,meter);
   validateReceipt(l,p,pair.run,arm,meter);arms[arm]={p,l,profile:l.binding.profile};
   if(arm==='usual'){need(dig(d.seriesSha256)&&await member(root,d.series)===await realpath(seriesPath),'ordinary-series-origin-mismatch');
    const actual=await readFile(seriesPath);meter.work.descriptorBytes+=actual.length;need(sha(actual)===d.seriesSha256&&same(series,JSON.parse(actual)),'ordinary-series-digest-mismatch');}
  }
  const a=arms.usual,b=arms.reference;need(a.l.binding.target!==b.l.binding.target&&a.l.binding.isolate!==b.l.binding.isolate,'same-target-or-isolate');
  const reason=guardWorkflow(pair.operation,a,b);if(reason)return {failure:reason};
  const inv=series.listenerInventory;need(inv,'ordinary-observer-capability-incomplete');
  const c=series.observerCost;need(c?.checks===12*a.p.scopeKeys.length&&c.calls===3*c.checks&&c.responseRows===c.calls,'ordinary-observer-cost-incomplete');
  meter.add('captureCalls',c.calls);meter.add('captureResponseRows',c.responseRows);
  const old=[inv.checkpoints[0],a.p.ready,...inv.checkpoints.slice(1)],pts=[series.points[0],a.p.ready,...series.points.slice(1)];
  need(inv.epochId===a.p.epochId&&same(inv.profile,a.profile),'ordinary-capture-epoch-mismatch');
  const oldReason=checkListenerInventory({...inv,checkpoints:old},series.identity,series.rootIds,pts);need(!oldReason,oldReason);
  for(const [i,st] of a.l.stages.entries()){
   need(st.usualHeapSha256===old[i].snapshotSha256,'ordinary-stage-heap-digest-mismatch');
   for(const [j,o] of st.before.entries()){
    const g=old[i].before[j];need(admissiblePage(g?.observation,o.owner,g?.entries??[],a.l.observer.token)&&
     same(g.observation,o.observation)&&same(old[i].after[j]?.observation,g.observation),'ordinary-independent-census-unbound');
    need(g?.backendNodeId===o.owner&&g.rootId===series.rootIds[j]&&same(ordered(g.entries.map(e=>motif(e,o.scope))),ordered(o.rows.map(r=>motif(r,o.scope)))),'ordinary-inventory-disagreement');
   }
  }
  meter.add('checkpointComparisons',old.reduce((n,st)=>n+[st.before,st.after].flat().reduce((a,o)=>a+1+o.entries.length,0),0));
  const u=a.l.stages.map(s=>flat(s.before)),r=b.l.stages.map(s=>flat(s.before));
  for(const i of [0,1])need(same(ordered(u[i].map(x=>x.k)),ordered(r[i].map(x=>x.k))),'incomparable-pre-action-membership');
  return {a,b,u,r,old,scope:pair.operation.scope,operation:pair.operation,observed:[],failure:null};
 }catch(e){return {failure:e.message};}
}
export function observeOrdinary(ctx,pointIndex,heap,index,meter){
 if(ctx.failure||pointIndex===0)return;
 try{
  const i=pointIndex+1,owners=ctx.old[i].before;
  const obs=observeListenerReceivers(heap,owners,{has:()=>true},meter,index);need(!obs.reason,obs.reason);
  const map=new Map();
  for(const w of obs.witnesses.values()){const v=w.registration;map.set(key([v.rootId,v.eventType,v.capture,v.originalHandlerId]),w);}
  ctx.observed[i]=owners.flatMap((o,j)=>o.entries.map(e=>{
   const w=map.get(key([o.rootId,e.type,e.capture,e.handlerId]));return {scope:ctx.a.p.scopeKeys[j],m:motif(e,ctx.a.p.scopeKeys[j]),handler:e.handlerId,receiver:w?.targetId??null,suffix:w?.suffix??null};
  }));
 }catch(e){ctx.failure=e.message;}
}
export function decideLocal(ctx,meter){
 if(ctx.failure)return unknown(ctx.failure);
 try{
  const {u,r,scope,old}=ctx;const allReady=u[1].filter(x=>!u[0].some(base=>base.k===x.k));
  const phasesDone=ctx.observed.slice(2);need(phasesDone.length===4&&phasesDone.every(Array.isArray),'missing-ordinary-strong-path-stage');
  const traces=[];
  for(const x of allReady){
   const scopedIndex=ctx.a.p.scopeKeys.indexOf(x.scope),legacy=old[1].before[scopedIndex].entries.filter(y=>motif(y,x.scope)===x.m);
   const us=phasesDone.map(v=>v.filter(y=>y.m===x.m)),rs=r.slice(2).map(v=>v.filter(y=>y.m===x.m));
   meter.add('checkpointComparisons',u.concat(r).reduce((n,a)=>n+a.length,0)+phasesDone.reduce((n,a)=>n+a.length,0));
   const path=us.flat().find(v=>v.receiver!==null),handle=legacy[0]?.handlerId??null;
   const stable=!!path&&us.every(v=>v.length===1&&v[0].handler===handle&&v[0].receiver===path.receiver&&same(v[0].suffix,path.suffix));
   const otherMember=r.slice(2).some(v=>v.some(y=>y.scope===scope&&!r[0].some(z=>z.k===y.k)&&y.m!==x.m));
   const opaque=u.concat(r).some(v=>v.some(y=>y.scope===x.scope&&y.type===x.type&&y.capture===x.capture&&!y.site));
   let reason=null;
   if(opaque||u[0].some(v=>v.m===x.m)||!x.site||legacy.length!==1||u[1].filter(v=>v.m===x.m).length!==1||r[1].filter(v=>v.m===x.m).length!==1)reason='ambiguous-ready-membership';
   else if(x.once||u.slice(2).some(v=>v.some(y=>y.m===x.m&&y.once)))reason='once-registration-continuity-unobservable';
   else if(us.some(v=>v.some(y=>y.handler!==handle)))reason='usual-callback-rebound';
   else if(rs.some(v=>v.length))reason='reference-membership-remains-or-rebound';
   else if(otherMember&&x.scope===scope)reason='another-scoped-consumer-persists';
   else if(!stable)reason='usual-strong-receiver-path-unverified';
   traces.push({scope:x.scope,event:x.type,site:x.site,once:x.once,usualHandler:handle,usualReceiver:path?.receiver??null,
    usualSuffix:stable?path.suffix:null,usualStageEdges:us.map((v,j)=>({phase:phases[j+2],paths:v.map(y=>({handler:y.handler,receiver:y.receiver,suffix:y.suffix}))})),
    referenceCounts:rs.map(v=>v.length),referenceReceiver:null,registrationContinuity:'unknown',reason,status:reason?'unknown':'scoped-membership-contrast'});
  }
  const ids=[...new Set(traces.filter(t=>t.scope===scope&&t.usualReceiver!==null).map(t=>t.usualReceiver))],decisions=[];
  for(const id of ids){
   const rows=traces.filter(t=>t.scope===scope&&t.usualReceiver===id);
   const other=phasesDone.some(v=>v.some(w=>w.receiver===id&&w.scope!==scope));
   const reason=other?'another-observed-owner-live':rows.find(t=>t.reason)?.reason??null;
   decisions.push({usualReceiver:id,referenceReceiver:null,selected:false,status:reason?'unknown':'scoped-path-contrast',reason,originalScopedPaths:rows.length});
  }
  return attributeAction(ctx,{status:'compared',reason:null,operation:ctx.operation,transitions:traces,decisions,coordinates:{usualEpoch:ctx.a.p.epochId,referenceEpoch:ctx.b.p.epochId},
   limits:'Declared scopes at six checkpoints. Only the usual arm has heap receiver paths at the four settled observations. Reference membership, callback identity and uninterrupted enrollment are separate facts. No evidence of whole-heap absence or anomaly.'},allReady,meter);
 }catch(e){return unknown(e.message);}
}
