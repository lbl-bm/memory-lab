// Receivers enter here only after the in-process local graph and delivery verifiers agree.
// The fallback and the normal ranking both use the original R4 cohorts.
export function exchangeFour({points,comparison,indexes,options,baseline,evidence,select,catalog,meter,describe}){
  const originals=baseline.groups,originalIds=originals.flatMap(g=>g.instances.map(x=>x.nodeId));
  const report={status:'unchanged',reason:null,added:[],displaced:[],oldCount:originalIds.length,newCount:originalIds.length,
    oldFamilies:originals.map(g=>g.familyKey),newFamilies:originals.map(g=>g.familyKey),
    preselection:{scopeReceiver:evidence.receiver??null,sibling:evidence.peer??null,reason:evidence.reason??null,
      matchedDelivery:!!evidence.destination,existingIndexProbes:meter.work.indexProbes,existingSuffixEdges:meter.work.slotEdges},
    exchangeAllowance:4096,exchangeCharged:0,donor:null,recipient:null,changes:[]};
  const keep=reason=>({selection:baseline,report:{...report,reason}});
  if(evidence.reason||!evidence.receiver)return keep(evidence.reason??'missing-verified-receiver');
  const receiver=evidence.receiver,peer=evidence.peer;
  if(originalIds.includes(receiver))return keep('already-in-original-selection');
  if(originals.length!==16||originalIds.length!==64||options.maxGroups!==16||options.maxInstances!==64)return keep('four-seat-full-layout-required');
  const last=points.findLastIndex(p=>p.phase==='back');
  function charge(n=1){
    if(report.exchangeCharged+n>report.exchangeAllowance)throw Error('four-seat-comparison-budget');
    meter.add('familyLookups',n);report.exchangeCharged+=n;
  }
  // Binary-search storage is already present for each snapshot. Charge the conservative maximum,
  // including the final equality check, for each sorted-set membership lookup.
  const lookup=(set,id)=>{charge(set?2+Math.ceil(Math.log2(set.size+1)):1);return set?.has(id)??false;};
  try{
    charge(originalIds.length+originals.length);
    if(lookup(indexes[0].allIds,receiver))return keep('receiver-present-at-baseline');
    let family=null;
    for(const g of comparison.candidates){charge();if(lookup(indexes[last].byGroup.get(g.familyKey),receiver)){family=g;break;}}
    if(!family||originals.some(g=>g.familyKey===family.familyKey))return keep('receiver-not-in-an-outside-survivor-family');
    const stages=indexes.slice(1,last+1).filter(i=>lookup(i.byGroup.get(family.familyKey),receiver)).length;
    if(family.classification!=='continuous-growth'&&stages<2)return keep('receiver-fails-original-screen');
    const donor=originals.findLast(g=>g.instances.length===4&&g.instances.every(i=>i.nodeId!==receiver&&i.nodeId!==peer));
    if(!donor)return keep('no-four-seat-donor');
    const kept=originals.filter(g=>g!==donor);
    const fills=new Map(kept.map(g=>[g.familyKey,[]]));let remaining=3;
    while(remaining){
      let progress=false;
      for(const g of kept){
        const extras=fills.get(g.familyKey),used=g.instances.length+extras.length;charge();
        if(used>=options.maxInstancesPerGroup)continue;
        const next=catalog.get(g.familyKey)?.sampleOrder.find(id=>{
          charge(1+used);return !g.instances.some(x=>x.nodeId===id)&&!extras.includes(id);
        });
        if(next!==undefined){extras.push(next);progress=true;if(!--remaining)break;}
      }
      if(!progress)return keep('three-existing-cohort-seats-unavailable');
    }
    const count=indexes[last].byGroup.get(family.familyKey).size;
    // Only the incoming family is materialized. Bound two baseline passes, sorting/cohort
    // construction, per-stage membership tests and the three cached filler descriptions.
    const globalProbe=2+Math.ceil(Math.log2(Math.max(...indexes.map(i=>i.allIds.size))+1));
    const incomingAllowance=(count+1)*(16+2*Math.ceil(Math.log2(count+1))+(points.length+2)*globalProbe)
      + 4*points.length*(globalProbe+4)+3*options.maxInstancesPerGroup+2*originalIds.length;
    charge(incomingAllowance);
    const incoming=select(points,{candidates:[family]},indexes,options,new Map([[family.familyKey,[receiver]]])).groups[0];
    const groups=kept.map(g=>{
      const ids=fills.get(g.familyKey);if(!ids.length)return g;
      const extra=ids.map(id=>describe(id,g.familyKey,points,indexes,last));
      return {...g,instances:[...g.instances,...extra],selectedInstanceCount:g.selectedInstanceCount+extra.length,omittedInstanceCount:g.omittedInstanceCount-extra.length,
        cohorts:g.cohorts.map(c=>({...c,selectedInstanceCount:c.selectedInstanceCount+extra.filter(x=>x.firstObservedCycle===c.firstObservedCycle).length}))};
    });
    groups.push(incoming);
    const nextIds=groups.flatMap(g=>g.instances.map(x=>x.nodeId)),oldSet=new Set(originalIds),newSet=new Set(nextIds);
    const added=nextIds.filter(id=>!oldSet.has(id)),displaced=originalIds.filter(id=>!newSet.has(id));
    if(groups.length!==16||newSet.size!==64||added.length!==4||displaced.length!==4||!newSet.has(receiver)||displaced.includes(peer))throw Error('four-seat-invariant');
    const selection={...baseline,groups,omittedInstanceCount:groups.reduce((n,g)=>n+g.omittedInstanceCount,0)};
    return {selection,report:{...report,status:'exchanged',reason:'single-verified-four-seat-family-exchange',
      newFamilies:groups.map(g=>g.familyKey),donor:donor.familyKey,recipient:family.familyKey,added,displaced,
      changes:[...displaced.map(id=>({id,family:donor.familyKey,reason:'last-replaceable-four-seat-family'})),
        {id:receiver,family:family.familyKey,reason:'verified-scope-receiver'},
        ...kept.flatMap(g=>fills.get(g.familyKey).map(id=>({id,family:g.familyKey,reason:'next-existing-cohort-seat'})))]}};
  }catch(e){if(['four-seat-comparison-budget','local-graph-budget'].includes(e.message))return keep(e.message);throw e;}
}
