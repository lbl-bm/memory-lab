// R14 decision replay only. Callers supply already verified, normalized
// checkpoint inventories and receiver paths. No raw heap or browser I/O.
const key = JSON.stringify;
const need = (ok, reason) => { if (!ok) throw Error(reason); };
const unknown = reason => ({status:'unknown', reason, transitions:[], decisions:[]});
const phases=[['baseline',0],['ready',0],['back',1],['back',2],['back',3],['followup',3]];
const site=s=>s?[s.sha256,s.line,s.column]:null;
const motif=(r,scope)=>key([scope,r.type,r.capture,site(r.site)]);

// Only the two receiver shapes produced by observeListenerReceivers qualify.
function receiverPath({handler,receiver,suffix}){
  if(!Number.isSafeInteger(handler)||!Number.isSafeInteger(receiver)||!Array.isArray(suffix))return false;
  const [first,last]=suffix;
  if(first?.sourceId!==handler||first.type!=='internal')return false;
  if(suffix.length===1)return first.nameOrIndex==='bound_this'&&first.targetId===receiver;
  return suffix.length===2 && first.nameOrIndex==='context' && Number.isSafeInteger(first.targetId) &&
    last?.sourceId===first.targetId && last.type==='context' && last.nameOrIndex==='this' && last.targetId===receiver;
}

function guardWorkflow(operation,a,b){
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

export function decideLocal(ctx){
 if(ctx?.failure)return unknown(ctx.failure);
 try{
  const {u,r,scope,old,a,b,operation}=ctx;
  const invalid=guardWorkflow(operation,a,b);
  if(invalid)return unknown(invalid);
  need(scope===operation.scope && a.p.build && a.p.route && a.profile && a.p.epochId && b.p.epochId &&
    a.p.scriptDigests?.length, 'incomplete-pair');
  for(const [rows,arm] of [[u,a],[r,b]]){
    need(rows.length===6 && arm.l.stages.length===6 && phases.every((_,i)=>arm.l.stages[i]?.digest),'incomplete-checkpoints');
    for(const stage of rows)need(Array.isArray(stage),'missing-inventory');
  }
  for(const i of [0,1])need(same(u[i].map(x=>x.k).sort(),r[i].map(x=>x.k).sort()),'incomparable-pre-action-membership');
  let charged=0;
  const meter={add(_,n){charged+=n;need(charged<200000,'local-graph-budget');}};
  const allReady=u[1].filter(x=>!u[0].some(base=>base.k===x.k));
  const phasesDone=ctx.observed.slice(2);need(phasesDone.length===4&&Array.from(phasesDone).every(Array.isArray),'missing-ordinary-strong-path-stage');
  const traces=[];
  for(const x of allReady){
   const scopedIndex=ctx.a.p.scopeKeys.indexOf(x.scope),legacy=old[1].before[scopedIndex].entries.filter(y=>motif(y,x.scope)===x.m);
   const us=phasesDone.map(v=>v.filter(y=>y.m===x.m)),rs=r.slice(2).map(v=>v.filter(y=>y.m===x.m));
   meter.add('checkpointComparisons',u.concat(r).reduce((n,a)=>n+a.length,0)+phasesDone.reduce((n,a)=>n+a.length,0));
   const path=us.flat().find(v=>v.receiver!==null),handle=legacy[0]?.handlerId??null;
   const stable=!!path&&receiverPath(path)&&us.every(v=>v.length===1&&v[0].handler===handle&&v[0].receiver===path.receiver&&same(v[0].suffix,path.suffix));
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

const all = (values, n) => values.every(value => value === n);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);

function countStage(rows) {
  const byMotif = new Map(), bySignature = new Map();
  for (const row of rows) {
    byMotif.set(row.m, (byMotif.get(row.m) ?? 0) + 1);
    bySignature.set(row.k, (bySignature.get(row.k) ?? 0) + 1);
  }
  return {byMotif,bySignature};
}

function disposition(outcome, reason) {
  return {outcome, reason, requiresReview: outcome === 'attributed' || outcome === 'unknown'};
}

function attributeAction(ctx, comparison, addedAtReady, meter) {
  const {u,r,scope,observed} = ctx;
  const usual = u.map(countStage), reference = r.map(countStage);
  const observedPost = observed.slice(2);
  const inputRows = [...u,...r,...observedPost].reduce((n,stage) => n + stage.length, 0);
  meter.add('checkpointComparisons',inputRows);
  const counts = (arm, x) => arm.map(s => s.byMotif.get(x.m) ?? 0);
  const certificate = {
    scope,selector:ctx.operation.selector,region:ctx.operation.region,sourceBuild:ctx.a.p.build,
    usualDigests:ctx.a.l.stages.map(s=>s.digest),referenceDigests:ctx.b.l.stages.map(s=>s.digest),
    publicAction:ctx.b.p.action,primaryAtAction:[ctx.a.p.beforeClose,ctx.b.p.beforeClose],
    sideAtReady:[ctx.a.p.pre.side,ctx.b.p.pre.side],sideResponses:[ctx.a,ctx.b].map(arm=>arm.p.post.map(p=>p.other)),
    referenceIdentity:'unknown',registrationContinuity:'unknown',objectLifetime:'unknown'
  };
  const publicSibling = [ctx.a,ctx.b].every(arm => arm.p.pre.side === 1 && arm.p.pre.other === 'active' &&
    arm.p.post.every(p => p.side === 1 && p.other === arm.p.pre.other));
  function completeEvolution(arm) {
    // The ready inventory must contain every baseline member. Settles may lose a newly mounted
    // signature. New signatures, option changes, varying cardinality or baseline losses are ambiguous.
    const before=arm[0].bySignature, mounted=arm[1].bySignature;
    for(const [k,n] of before) if((mounted.get(k)??0)<n) return false;
    for(const post of arm.slice(2)) {
      for(const [k,n] of post.bySignature) if(n>(mounted.get(k)??0)) return false;
      for(const [k,n] of before) if((post.bySignature.get(k)??0)<n) return false;
      for(const [k,n] of arm[2].bySignature) if((post.bySignature.get(k)??0)!==n) return false;
      if(post.bySignature.size!==arm[2].bySignature.size) return false;
    }
    return true;
  }
  // A conservative allowance for all signature-map comparisons in completeEvolution on both arms.
  meter.add('checkpointComparisons', 10*(u[0].length+r[0].length)+6*(u[1].length+r[1].length)+2*inputRows);
  const closedInventories = completeEvolution(usual) && completeEvolution(reference);
  const facts = comparison.transitions.map((t,i) => {
    const x=addedAtReady[i], a=counts(usual,x), b=counts(reference,x);
    const q=ordinaryHandlers(t), stable=Boolean(t.usualSuffix) &&
      t.usualStageEdges.every(s => s.paths.length===1 && s.paths[0].handler===t.usualHandler && s.paths[0].receiver===t.usualReceiver && same(s.paths[0].suffix,t.usualSuffix));
    meter.add('checkpointComparisons',24 + observedPost.reduce((n,p)=>n+p.length,0));
    const otherHolder=Boolean(t.usualReceiver) && observedPost.some(p=>p.some(row=>row.receiver===t.usualReceiver && row.m!==x.m));
    const oldHandlerElsewhere=observedPost.some(p=>p.some(row=>row.handler===t.usualHandler && row.m!==x.m));
    const exactOptions=[...usual,...reference].every(s=>(s.byMotif.get(x.m)??0)===(s.bySignature.get(x.k)??0));
    const unique=t.site && !t.once && !['ambiguous-ready-membership','once-registration-continuity-unobservable'].includes(t.reason) &&
      a[0]===0 && b[0]===0 && a[1]===1 && b[1]===1 && exactOptions;
    return {index:i,scope:t.scope,handler:t.usualHandler,receiver:t.usualReceiver,motif:x.m,signature:x.k,
      usualCounts:a,referenceCounts:b,ordinaryHandlers:q,stableStrongPath:stable,otherHolder,oldHandlerElsewhere,
      uniqueAtReady:Boolean(unique),referenceGone:all(b.slice(2),0),ordinaryGone:all(a.slice(2),0),
      stays:all(b.slice(2),1)&&all(a.slice(2),1),completeEvolution:closedInventories};
  });
  const affected=facts.filter(f=>f.scope===scope && f.referenceGone);
  const changed=affected.length===1?affected[0]:null;
  const others=facts.filter(f=>f!==changed);
  const sibling=others.length===1?others[0]:null;
  // No reference callback or receiver IDs exist. A persistent motif only establishes
  // current membership. Also require an independent public work witness and a unique
  // complementary ordinary receiver before discharging the sibling for this action.
  const exactChange=closedInventories && changed?.uniqueAtReady && !changed.oldHandlerElsewhere &&
    !changed.otherHolder && (changed.ordinaryGone || changed.stableStrongPath);
  const separateSibling=Boolean(exactChange && sibling?.uniqueAtReady && sibling.stays &&
    sibling.stableStrongPath && publicSibling && !sibling.otherHolder && !sibling.oldHandlerElsewhere &&
    sibling.handler!==changed.handler && (!changed.receiver || sibling.receiver!==changed.receiver));
  const separable=exactChange && (others.length===0 || separateSibling);
  const accounted=comparison.transitions.map((t,i)=>{
    const f=facts[i];
    let d=disposition('unknown',t.reason??'action-attribution-ambiguous');
    if (closedInventories && f.scope===scope && f.uniqueAtReady && f.ordinaryGone && f.referenceGone &&
        !f.oldHandlerElsewhere && f.ordinaryHandlers.every(stage=>stage.length===0)) {
      d=disposition('locally-released','ready-membership-absent-in-both-complete-scopes');
    } else if (f===changed && separable && changed.stableStrongPath &&
        [null,'another-scoped-consumer-persists'].includes(t.reason)) {
      d=disposition('attributed','unique-action-contrast-with-ordinary-strong-path');
    } else if (f===sibling && separateSibling) {
      d=disposition('unaffected-current-member','distinct-ordinary-path-with-public-sibling-response');
    }
    return {...t,actionEvidence:{...f,...d}};
  });
  const decisions=comparison.decisions.map(d=>{
    const rows=accounted.filter(t=>t.scope===scope && t.usualReceiver===d.usualReceiver);
    meter.add('checkpointComparisons',accounted.length);
    const safe=rows.length && rows.every(t=>t.actionEvidence.outcome==='attributed') &&
      (d.status==='scoped-path-contrast' || d.reason==='another-scoped-consumer-persists');
    const unaffected=rows.length && rows.every(t=>t.actionEvidence.outcome==='unaffected-current-member') &&
      d.reason==='reference-membership-remains-or-rebound';
    const outcome=safe?disposition('attributed','all-receiver-paths-bound-to-action'):
      unaffected?disposition('unaffected-current-member','all-observed-receiver-paths-independent-of-action'):
        disposition('unknown',d.reason??'receiver-not-uniquely-bound-to-action');
    return {...d,priorStatus:d.status,priorReason:d.reason,
      status:safe?'scoped-path-contrast':'unknown',reason:safe?null:outcome.reason,
      actionEvidence:{...outcome,transitions:rows.map(t=>t.actionEvidence.index)}};
  });
  return {...comparison,transitions:accounted,decisions,actionAttribution:{version:1,certificate,
    uniqueChangedTransition:changed?.index??null,separateSiblingTransition:separateSibling?sibling.index:null,
    interpretation:'Each item describes a sampled action and local path. Unknowns require review. A locally resolved row never excludes a receiver or other holders.'}};
}

function ordinaryHandlers(transition) {
  return transition.usualStageEdges.map(stage=>stage.paths.map(row=>row.handler));
}

export function renderActionReview(proof) {
  if(!proof?.actionAttribution) return '\n## Action attribution and expanded review\n\n| Item | Outcome | Review | Evidence |\n| --- | --- | --- | --- |\n| P0 | unknown | required | '+String(proof?.reason??'missing-validated-pair').replace(/[|\r\n]/g,' ')+' |\n';
  const safe=value=>String(value??'unknown').replace(/[|\r\n]/g,' ');
  const lines=['','## Action attribution and expanded review','',
    'All original path and receiver records are shown. Required includes every retained lead and every unresolved record. Audited rows describe this operation and scope only.',
    '', '| Item | Scope / event | Ordinary receiver | Outcome | Review | Evidence |',
    '| --- | --- | --- | --- | --- | --- |'];
  function row(key,label,id,e) {
    lines.push('| '+[key,label,id??'unmapped',e.outcome,e.requiresReview?'required':'audited',e.reason].map(safe).join(' | ')+' |');
  }
  proof.transitions.forEach((t,i)=>row('T'+i,t.scope+' / '+t.event,t.usualReceiver,t.actionEvidence));
  proof.decisions.forEach((d,i)=>row('D'+i,'receiver',d.usualReceiver,d.actionEvidence));
  return lines.join('\n')+'\n';
}
