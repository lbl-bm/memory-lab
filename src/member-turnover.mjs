// Reuse the outgoing slots decoded by R8. Identity storage is shared per collection per stage.
export const membershipLimit = 8192;
export function checkpointCollections(ledger) {
  const cache = new Map();
  return (holder, edges, members) => {
    if (cache.has(holder)) return cache.get(holder);
    let value;
    if (members.length > membershipLimit-ledger.used) {
      ledger.denied++; value={reason:'membership-id-budget'};
    } else {
      const ids=new Set(), positions=new Set();
      for(const e of members){ids.add(e.to.id);positions.add(e.name);}
      const unsupported=edges.some(e=>e.type==='element' && !(e.to.type==='closure' || (e.to.type==='object' && !e.to.name.startsWith('system /'))));
      if(unsupported || ids.size!==members.length || positions.size!==members.length) {
        ledger.ambiguous++;value={reason:'ambiguous-or-unsupported-members'};
      } else {
        ledger.used+=ids.size; value={holder,ids};
      }
    }
    cache.set(holder,value);
    return value;
  };
}

export function displacedCohorts(stages,last) {
  if(!stages[last]?.observed || !stages.at(-1)?.observed || stages.length!==last+2) return [];
  const final=stages[last],follow=stages.at(-1);
  const complete=s=>s.observed===true && s.boundFunction===final.boundFunction &&
    s.membership?.ids instanceof Set && s.membership.holder===final.membership?.holder;
  const proofs=[];
  for(let birth=2;birth<last;birth++){
    if(!stages.slice(birth-1).every(complete))continue;
    const before=stages[birth-1].membership.ids, now=stages[birth].membership.ids;
    const arrivals=[...now].filter(id=>!before.has(id));
    if(!arrivals.length || arrivals.some(id=>final.membership.ids.has(id)||follow.membership.ids.has(id)))continue;
    if(stages.slice(0,birth-1).some(s=>arrivals.some(id=>s.membership?.ids?.has(id))))continue;
    const departures=[],replacements=new Set();
    let reentered=false;
    for(let j=birth+1;j<=last;j++){
      const prior=stages[j-1].membership.ids, current=stages[j].membership.ids;
      const left=arrivals.filter(id=>prior.has(id)&&!current.has(id));
      if(!left.length)continue;
      if(stages.slice(j+1).some(s=>left.some(id=>s.membership.ids.has(id)))){reentered=true;break;}
      departures.push({checkpoint:j,ids:left});
      for(const id of current){
        if(prior.has(id) || stages.slice(0,j).some(s=>s.membership?.ids?.has(id)))continue;
        if(stages.slice(j).every(s=>s.membership.ids.has(id)))replacements.add(id);
      }
    }
    if(!reentered && replacements.size)proofs.push({admissionCheckpoint:birth,admitted:arrivals,departures,
      survivingReplacements:[...replacements]});
  }
  return proofs;
}

export function promoteTurnover(ranked,unranked,work,points,last,r4Count,ledger){
  const before=ranked.map(r=>r.nodeId),base=new Set(before.slice(0,r4Count));
  const oldRanks=new Map(before.map((id,i)=>[id,i+1]));
  const rows=new Map([...ranked,...unranked].map(r=>[r.nodeId,r]));
  const promoted=[],outcomes=[];
  for(const w of work){
    const row=rows.get(w.id);
    if(!row || base.has(w.id))continue;
    const proofs=displacedCohorts(w.stages,last);
    const problem=w.stages.find(s=>s.observed===null || s.membership?.reason);
    const reason=proofs.length?null:!w.stages.length?'followup-required':problem?.membership?.reason??problem?.reason??'no-complete-younger-cohort-displacement';
    outcomes.push({nodeId:w.id,priorR8Rank:oldRanks.get(w.id)??null,cohorts:proofs.length,reason});
    if(!proofs.length)continue;
    const {edges,member,rootId}=w.template,final=w.stages[last];
    const observations=w.stages.map(s=>s.observed===null?null:!!s.observed&&s.boundFunction===final.boundFunction);
    let consecutive=0;
    for(let i=last;i>=1&&points[i].phase==='back'&&observations[i];i--)consecutive++;
    const {reason:oldReason,...rest}=row;
    promoted.push({...rest,status:'persistent-retention-lead',growthBasis:'same-owner-member-turnover',rootId,holderId:edges.at(-1).source.id,
      growthHolderId:edges[member].source.id,consecutiveCloses:consecutive,observations,
      turnover:{collectionId:edges[member].source.id,memberId:edges[member].target.id,handlerId:edges.at(-1).source.id,
        receiverId:w.id,priorR8Rank:oldRanks.get(w.id)??null,cohorts:proofs},
      observedPath:{checkpoint:{phase:points[last].phase,cycle:points[last].cycle},edges:edges.map(e=>({sourceId:e.source.id,targetId:e.target.id,type:e.type,nameOrIndex:e.nameOrIndex})),
        boundFunctionId:final.boundFunction,memberIndexByCheckpoint:w.stages.map((s,i)=>observations[i]?s.memberIndex:null)}});
  }
  promoted.sort((a,b)=>b.turnover.cohorts.length-a.turnover.cohorts.length||a.nodeId-b.nodeId);
  const ids=new Set(promoted.map(r=>r.nodeId)),tail=ranked.slice(r4Count).filter(r=>!ids.has(r.nodeId));
  ranked.splice(r4Count,ranked.length-r4Count,...promoted,...tail);
  for(let i=unranked.length-1;i>=0;i--)if(ids.has(unranked[i].nodeId))unranked.splice(i,1);
  return {method:'same-owner-member-turnover',originalR8Order:before,r4Prefix:r4Count,promoted:promoted.length,
    identityEntries:ledger.used,identityLimit:membershipLimit,deniedCollections:ledger.denied,ambiguousCollections:ledger.ambiguous,outcomes,
    interpretation:'Membership changes are sampled relative to one specific array and verified receiver route. Positions can move. Missing a member in this holder does not establish collection by GC. A resident can legitimately outlive younger peers. Expected lifetime and anomaly remain unknown.'};
}
