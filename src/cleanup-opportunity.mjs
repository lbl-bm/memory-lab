import { createHash } from 'node:crypto';
import { jquery371 } from './jquery-dispatch.mjs';
import { checkListenerInventory, observeListenerReceivers } from './listener-witness.mjs';

const validId = n => Number.isSafeInteger(n) && n > 0;
const digest = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const validSession = s => validId(s?.browserPid) && ['isolateId','targetId','loaderId'].every(k => typeof s[k] === 'string' && s[k].length>0);
const sameSession = (a,b) => validSession(a) && validSession(b) && ['browserPid','isolateId','targetId','loaderId'].every(k=>a[k]===b[k]);

function checkEvidence(series, points, raw) {
  if (!raw) return 'missing-cleanup-evidence';
  if (raw.version!==1 || raw.authority!=='caller-observed-disposal-return') return 'unrecognized-cleanup-evidence';
  if (!sameSession(raw.session,series.identity?.session) || raw.epochId!==series.identity?.epochId) return 'cleanup-session-mismatch';
  const inv=series.listenerInventory;
  const problem=checkListenerInventory(inv,series.identity,series.rootIds,points);
  if (problem) return problem;
  if (!Array.isArray(raw.frames) || raw.frames.length<3 || raw.frames.length>=points.length ||
      !Array.isArray(raw.calls) || raw.calls.length>64) return 'incomplete-cleanup-window';
  const start=points.length-raw.frames.length;
  let order=0;
  for (const [j,frame] of raw.frames.entries()) {
    const i=start+j, point=points[i];
    if (point.phase!==(j===raw.frames.length-1?'followup':'back') || frame?.phase!==point.phase ||
        frame.cycle!==point.cycle || frame.snapshotSha256!==inv.checkpoints[i].snapshotSha256) return 'cleanup-checkpoint-mismatch';
    for (const bracket of [frame.before,frame.after]) {
      if (!bracket || !sameSession(raw.session,bracket.session) || !validId(bracket.order) || bracket.order<=order ||
          !Array.isArray(bracket.scopes) || bracket.scopes.length>64) return 'invalid-cleanup-bracket';
      order=bracket.order;
      const scopes=new Set();
      for (const s of bracket.scopes) {
        if (!validId(s?.scopeId) || scopes.has(s.scopeId)) return 'ambiguous-cleanup-scope';
        scopes.add(s.scopeId);
        if (s.state==='scope-unavailable' && s.promiseId===null && s.methodId===null) continue;
        if (!['pending','fulfilled','rejected'].includes(s.state) || !validId(s.promiseId) || !validId(s.methodId)) return 'invalid-completion-observation';
      }
    }
    if (!equal(frame.before.scopes,frame.after.scopes)) return 'changing-cleanup-bracket';
  }
  const scopes=new Set(),promises=new Set();
  let callOrder=raw.frames[0].after.order;
  for (const c of raw.calls) {
    if (!sameSession(raw.session,c?.session) || !validId(c.order) || c.order<=callOrder || c.order>=raw.frames[1].before.order ||
        c.beforeSha256!==raw.frames[0].snapshotSha256) return 'cleanup-call-outside-window';
    callOrder=c.order;
    if (!validId(c.scopeId) || !validId(c.methodId) || !validId(c.priorPromiseId) || c.priorState!=='pending' ||
        c.returnedPromiseId!==c.priorPromiseId || !digest(c.sourceSha256)) return 'unbound-disposal-return';
    if (scopes.has(c.scopeId) || promises.has(c.priorPromiseId)) return 'ambiguous-cleanup-generation';
    scopes.add(c.scopeId);promises.add(c.priorPromiseId);
  }
  return null;
}

function readStage(heap, roots, targets) {
  const tables=new Map(), scripts=new Map();
  function inspectTable({view,registration,proof,records,receiver}) {
    const {slot,id,type,name}=view;
    function sourceHash(method) {
      if (method===null || type(method)!=='closure') return null;
      const shared=slot(method,'internal','shared'),script=slot(shared,'internal','script');
      if (script===null) return null;
      if (!scripts.has(script)) {
        const src=slot(script,'internal','source');
        scripts.set(script,src!==null && type(src)==='string' ? createHash('sha256').update(name(src)).digest('hex') : null);
      }
      return scripts.get(script);
    }
    const key=JSON.stringify([registration,proof.profile,proof.scriptId,proof.ownerProperty,proof.storeId,proof.eventsId,proof.arrayId]);
    const items=new Map();
    for (const record of records) {
      const scope=slot(record.offset,'property','data');
      const method=slot(scope,'property','dispose'),promise=slot(scope,'property','finished');
      const owner=scope!==null && type(scope)==='object' && method!==null && promise!==null && type(promise)==='object' && name(promise)==='Promise';
      const app=receiver(record.fn);
      items.set(record.recordId,{recordId:record.recordId,handlerId:id(record.fn),scopeId:owner?id(scope):null,
        methodId:owner?id(method):null,promiseId:owner?id(promise):null,sourceSha256:owner?sourceHash(method):null,
        targetId:app?.targetId??null,suffix:app?.suffix??null,
        storage:[...proof.storage,{sourceId:proof.arrayId,targetId:record.recordId,type:'element',nameOrIndex:record.index},record.recordEdge]});
    }
    tables.set(key,{registration,proof,items});
  }
  const measured=observeListenerReceivers(heap,roots,new Set(),{adapters:[jquery371],dispatchTargets:targets,inspectTable});
  return {tables,problem:measured.reason??(measured.dispatchTruncated?'cleanup-table-budget':null)};
}
const sameOwner = (record,call) => record?.scopeId===call.scopeId && record.methodId===call.methodId &&
  record.promiseId===call.priorPromiseId && record.sourceSha256===call.sourceSha256;

function certify(call,frames,stages) {
  const audit={scopeId:call.scopeId,methodId:call.methodId,promiseId:call.priorPromiseId,sourceSha256:call.sourceSha256,
    states:[],enrolledRecords:[],releasedRecords:[],continuingRecords:[],matchedRecords:[]};
  for (const [i,f] of frames.entries()) {
    const s=f.before.scopes.find(s=>s.scopeId===call.scopeId);
    audit.states.push(s?.state??'scope-unobserved');
    if (s?.methodId!==call.methodId || s?.promiseId!==call.priorPromiseId) {
      audit.reason=s?.state==='scope-unavailable'?'scope-unavailable':'method-or-generation-changed';break;
    }
    if (s.state!==(i===0?'pending':'fulfilled')) {audit.reason='completion-not-observed-at-required-stage';break;}
  }
  if (audit.reason) return {audit,hits:[]};
  const hits=[];
  for (const [key,pre] of stages[0].tables) {
    const enrolled=[...pre.items.values()].filter(r=>sameOwner(r,call));
    if (!enrolled.length) continue;
    audit.enrolledRecords.push(...enrolled.map(r=>r.recordId));
    const later=stages.slice(1).map(s=>s.tables.get(key));
    if (later.some(t=>!t)) continue; // A missing or unrecognized table cannot establish removal.
    const removed=enrolled.filter(r=>later.every(t=>!t.items.has(r.recordId))).map(r=>r.recordId);
    audit.releasedRecords.push(...removed);
    if (!removed.length) continue;
    for (const r of enrolled) {
      if (!r.targetId || !r.suffix) continue;
      const observations=later.map(t=>t.items.get(r.recordId));
      if (!observations.every(o=>sameOwner(o,call) && o.handlerId===r.handlerId && o.targetId===r.targetId && equal(o.suffix,r.suffix))) continue;
      audit.continuingRecords.push(r.recordId);
      const finalBack=observations.at(-2);
      hits.push({scopeId:call.scopeId,promiseId:call.priorPromiseId,methodId:call.methodId,sourceSha256:call.sourceSha256,
        recordId:r.recordId,handlerId:r.handlerId,targetId:r.targetId,releasedRecordIds:removed,
        registration:pre.registration,dispatch:{...pre.proof,recordId:r.recordId,applicationHandlerId:r.handlerId,storage:finalBack.storage},
        suffix:r.suffix,checkpoints:frames.map((f,i)=>({phase:f.phase,cycle:f.cycle,snapshotSha256:f.snapshotSha256,
          recordIndex:(i===0?r:observations[i-1]).storage.find(e=>e.type==='element').nameOrIndex}))});
      audit.matchedRecords.push(r.recordId);
    }
  }
  audit.reason=hits.length?'completed-scope-with-continuing-registration':!audit.enrolledRecords.length?'no-source-bound-enrollment':
    !audit.releasedRecords.length?'no-confirmed-co-owned-removal':'original-registration-not-continuously-observed-on-a-sampled-receiver';
  return {audit,hits};
}

export async function applyCleanupOpportunity(ranking,series,points,readBoundHeap) {
  const raw=series.cleanupEvidence;
  const summary=ranking.cleanupWitness={status:'unknown',reason:'missing-cleanup-evidence',matchedObjects:0,actions:[],
    interpretation:'Caller-observed completion and removal of a co-owned record bound to the same hashed snapshots. A surviving registration is a review lead. Other duties, intent and causes are unknown.'};
  const problem=checkEvidence(series,points,raw);
  if (problem) {summary.reason=problem;return;}
  if (!raw.calls.length) {summary.reason='no-disposal-call-observed';return;}
  if (ranking.listenerWitness?.status!=='observed') {summary.reason=ranking.listenerWitness?.reason??'missing-verified-native-inventory';return;}
  const targets=new Set([...ranking.ranked,...ranking.unranked].map(r=>r.nodeId));
  const start=points.length-raw.frames.length,stages=[];
  for (const [j,frame] of raw.frames.entries()) {
    const i=start+j, heap=await readBoundHeap(points[i],frame.snapshotSha256);
    if (!heap) {summary.reason='cleanup-snapshot-digest-mismatch';return;}
    const stage=readStage(heap,series.listenerInventory.checkpoints[i].before,targets);
    if (stage.problem) {summary.reason=stage.problem;return;}
    stages.push(stage);
    await new Promise(done=>setImmediate(done));global.gc?.();
  }
  const matches=new Map();
  for (const call of raw.calls) {
    const {audit,hits}=certify(call,raw.frames,stages);
    summary.actions.push(audit);
    for (const h of hits) {
      if (!matches.has(h.targetId)) matches.set(h.targetId,[]);
      matches.get(h.targetId).push(h);
    }
  }
  summary.matchedObjects=matches.size;
  summary.reason=matches.size?'completed-scope-with-continuing-registration':'no-qualified-registration';
  if (!matches.size) return;
  summary.status='observed';
  const high=[];
  for (const r of [...ranking.ranked,...ranking.unranked]) {
    const evidence=matches.get(r.nodeId);
    if (!evidence) continue;
    const {reason,...rest}=r,w=evidence[0];
    high.push({...rest,status:'persistent-retention-lead',growthBasis:'completed-cleanup-opportunity',
      previousRank:r.rank??null,previousReason:reason??null,cleanup:evidence,rootId:w.registration.rootId,holderId:w.suffix.at(-1).sourceId,
      observations:points.map((p,i)=>i<start?null:true),
      observedPath:{checkpoint:ranking.pathCheckpoint,registration:w.registration,dispatch:w.dispatch,edges:w.suffix}});
  }
  // All verified objects are one evidence tie; numeric ID is only display order.
  ranking.ranked=[...high.sort((a,b)=>a.nodeId-b.nodeId),...ranking.ranked.filter(r=>!matches.has(r.nodeId))];
  ranking.unranked=ranking.unranked.filter(r=>!matches.has(r.nodeId));
  ranking.ranked.forEach((r,i)=>{r.rank=i+1;});ranking.status='leads-found';
}
