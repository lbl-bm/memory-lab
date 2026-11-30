import {createHash} from 'node:crypto';

const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const token=s=>typeof s==='string' && /^[a-z0-9-]{1,64}$/.test(s);
const hash=s=>createHash('sha256').update(s).digest('hex');
const requireFact=(condition,reason)=>{if(!condition)throw Error(reason);};

// Only public routing keys, externally issued challenges and the physical destination are used here.
// Receiver and handler identities are joined separately from the existing ordinary-heap proof.
export function checkDelivery(ctx,meter) {
  const sides=[ctx.a,ctx.b], receipts=sides.map(s=>s.p.delivery19);
  requireFact(receipts.every(r=>r?.version===1),'missing-destination-observations');
  const [a,b]=receipts, spec=a.recipe;
  requireFact(equal(spec,b.recipe)&&spec&&['download','indexeddb'].includes(spec.channel),'different-delivery-recipe');
  const {primary,peer,payloads,tags}=spec;
  requireFact(token(primary)&&token(peer)&&primary!==peer&&Array.isArray(payloads)&&payloads.length===2&&payloads.every(token)&&payloads[0]!==payloads[1]&&
    Array.isArray(tags)&&tags.length===5&&tags.every(token)&&new Set(tags).size===5&&!tags.includes('delivery'),'ambiguous-challenge-input');
  requireFact(spec.owner===ctx.scope&&spec.selector===ctx.operation.selector&&spec.region===ctx.operation.region&&
    typeof spec.selector==='string'&&spec.selector.length>0&&ctx.operation.scope===ctx.scope,'wrong-challenged-scope');
  const wanted=(who,tag)=>who+'-'+tag+(spec.channel==='download'?'.txt':'');
  const contents=(rows,expect,key)=>Array.isArray(rows)&&rows.length===1&&rows[0]?.key===key&&rows[0]?.body===expect;
  for(const [i,r] of receipts.entries()){
    const arm=sides[i], expected=spec.channel==='download'?'completed-download-stream':'independent-readonly-transaction';
    requireFact(r.source===expected&&r.run===arm.l.run&&r.epoch===arm.p.epochId&&r.build===arm.p.build&&r.route===arm.p.route,'unbound-destination-source');
    requireFact(Array.isArray(r.stages)&&r.stages.length===6&&Array.isArray(r.commands)&&r.commands.length<=32,'missing-delivery-stages');
    requireFact(r.commands.filter(c=>c==='invoke '+spec.selector).length===i,'incorrect-intervention-count');
    const ordinary=r.commands.filter(c=>c!=='invoke '+spec.selector);
    requireFact(ordinary.filter(c=>c==='observe ready').length===1&&ordinary.indexOf('observe ready')<ordinary.indexOf('close')&&
      ordinary.filter(c=>c.startsWith('observe ')).join('/')==='observe baseline/observe ready/observe back1/observe back2/observe back3/observe followup','missing-or-reordered-command');
    requireFact(equal(ordinary,arm.p.common)&&(!i||r.commands.indexOf('invoke '+spec.selector)===r.commands.indexOf('observe ready')+1),'action-order-mismatch');
    for(const [j,s] of r.stages.entries()){
      meter.add('checkpointComparisons',6);
      const frame=arm.l.stages[j];
      requireFact(s.index===j&&s.stageDigest===frame.digest&&s.phase===frame.phase&&s.cycle===frame.cycle,'wrong-delivery-checkpoint');
      const primaryKey=wanted(primary,'delivery');
      const pt=s.primary;
      requireFact(s.primaryKey===primaryKey&&Array.isArray(pt)&&pt.length<=1,'unbound-primary-destination');
      if(!i||j<2)requireFact(pt.length===0,'delivery-already-present-in-common-workflow');
      else requireFact(contents(pt,payloads[0]+'|delivery',primaryKey),'consumption-content-or-timing-mismatch');
      if(j===0){requireFact(s.peerKey===null&&equal(s.peer,[]),'unexpected-initial-peer');continue;}
      const tag=tags[j-1], peerKey=wanted(peer,tag);
      requireFact(s.peerKey===peerKey&&contents(s.peer,payloads[1]+'|'+tag,peerKey),'sibling-destination-content-changed');
    }
    const primaryKey=wanted(primary,'delivery'), keys=[primaryKey,...tags.map(tag=>wanted(peer,tag))];
    requireFact(r.reopened?.kind===(spec.channel==='indexeddb'?'separate-page-readonly-transaction':'completed-download-ledger')&&equal(r.reopened.keys,keys)&&
      equal(r.reopened.rows,[r.stages.at(-1).primary,...r.stages.slice(1).map(s=>s.peer)]),'destination-recheck-disagrees');
  }
  return {channel:spec.channel,scope:ctx.scope,operation:ctx.operation,primary,peer,
    challengeDigest:hash(JSON.stringify(spec)),stageDigests:receipts.map(r=>r.stages.map(s=>s.stageDigest)),
    evidence:'One scoped public action differed. Destination bytes and five sibling replies were independently checked on both arms.'};
}

export function deliveryEvidence(ctx,proof,meter){
  const result={};
  try{
    requireFact(!ctx?.failure&&proof.status==='compared',ctx?.failure??proof.reason??'incomparable-local-paths');
    result.destination=checkDelivery(ctx,meter);
    const aa=proof.actionAttribution,target=proof.transitions[aa?.uniqueChangedTransition],peer=proof.transitions[aa?.separateSiblingTransition];
    requireFact(target?.actionEvidence?.outcome==='attributed'&&peer?.actionEvidence?.outcome==='unaffected-current-member','ambiguous-original-or-sibling-path');
    const decision=proof.decisions.find(d=>d.usualReceiver===target.usualReceiver);
    requireFact(decision?.status==='scoped-path-contrast',decision?.reason??'receiver-not-selected');
    result.receiver=target.usualReceiver;result.peer=peer.usualReceiver;result.target=target;
  }catch(e){result.reason=e.message;}
  return result;
}

export function activeDelivery(ctx,proof,meter,checked=null){
  const out={version:1,status:'unknown',reason:null,leads:[],anomalyAssessment:'unknown',review:[],
    scope:'Matched operation and local ordinary receiver path only. Other holders, continuous registration and business necessity remain unknown.'};
  const observation=checked??deliveryEvidence(ctx,proof,meter);
  if(observation.destination)out.destination=observation.destination;
  try{
    requireFact(!observation.reason,observation.reason);
    const target=observation.target,decision=proof.decisions.find(d=>d.usualReceiver===observation.receiver);
    requireFact(decision?.status==='scoped-path-contrast'&&decision.selected===true,decision?.reason??'receiver-not-selected');
    out.leads.push({usualReceiver:target.usualReceiver,handler:target.usualHandler,scope:target.scope,event:target.event,
      site:target.site,usualStageEdges:target.usualStageEdges,referenceCounts:target.referenceCounts,peerReceiver:observation.peer,rank:1});
    out.status='attributed';
  }catch(e){out.reason=e.message;}
  // Keep the same expandable evidence, including every unresolved path or receiver.
  for(const [kind,rows] of [['path',proof.transitions],['receiver',proof.decisions]])for(const [index,row] of rows.entries()){
    const evidence=row.actionEvidence;
    out.review.push({kind,index,receiver:row.usualReceiver,localOutcome:evidence?.outcome??'unknown',
      requiresReview:evidence?.requiresReview!==false,deliveryOutcome:out.status==='attributed'&&row.usualReceiver===out.leads[0].usualReceiver?'attributed':'unknown'});
  }
  if(!out.review.length)out.review.push({kind:'pair',index:0,receiver:null,localOutcome:'unknown',requiresReview:true,deliveryOutcome:'unknown'});
  return out;
}
export function renderActiveRelease(a){
  return ['','## Scoped delivery attribution','',a.scope,'','Attribution '+a.status+'. '+(a.reason??a.destination.evidence),
    'Anomaly assessment remains unknown. The ordinary exploratory listing is separate.',
    ...a.leads.map(l=>'Observed original ordinary receiver #'+l.usualReceiver+', event '+l.event+', unaffected sibling #'+l.peerReceiver+'.'),
    'Expandable local path and receiver records '+a.review.length+', requiring review '+a.review.filter(r=>r.requiresReview).length+'.',''].join('\n');
}
