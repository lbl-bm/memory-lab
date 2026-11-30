import { checkpointCollections, promoteTurnover } from './member-turnover.mjs';
// Offline verification of one existing literal path per sampled object. No heap graph or
// external observer is retained between checkpoints. Coordinates are produced by the census.
const maxIndexBytes = 8 * 1024 ** 2;
const maxSlots = 8192;
export function createOfflineLookups(rootIds) {
  const roots = new Set(rootIds), stages = [];
  let bytes = 0;
  return {stages, get bytes() { return bytes; }, allocate(heap) {
    const size = 4 * (heap.snapshot.node_count + roots.size);
    if (size > maxIndexBytes - bytes) { stages.push(null); return null; }
    const table = {starts:new Uint32Array(heap.snapshot.node_count), rootOffsets:new Int32Array(roots.size).fill(-1), roots};
    bytes += size;
    stages.push(table);
    return table;
  }};
}
const ordinary = node => node?.type === 'object' && !node.name.startsWith('system /');
const named = name => typeof name === 'string' && name.length > 0 &&
  !['__proto__','prototype','constructor'].includes(name) && !/^(get|set) /.test(name);
export function offlineTemplate(path, roots) {
  const edges = path?.edges;
  if (!Array.isArray(edges) || edges.length < 2 || edges.length > 12) return null;
  const last = edges.at(-1);
  if (!roots.includes(path.declaredRootId) || edges[0].source.id !== path.declaredRootId ||
      !ordinary(edges[0].source) || !ordinary(last.target) || last.type !== 'internal' || last.nameOrIndex !== 'bound_this' ||
      last.source.type !== 'closure' || last.source.name !== 'native_bind') return null;
  const visited = new Set([path.declaredRootId]);
  let member = -1;
  for (const [i,e] of edges.entries()) {
    if (visited.has(e.target.id) || (i && edges[i-1].target.id !== e.source.id)) return null;
    visited.add(e.target.id);
    if (i === edges.length-1) break;
    if (!ordinary(e.source) || (i !== edges.length-2 && !ordinary(e.target))) return null;
    if (e.type === 'element' && e.source.name === 'Array' && member < 0 && Number.isSafeInteger(e.nameOrIndex) && e.nameOrIndex >= 0) member = i;
    else if (e.type !== 'property' || !named(e.nameOrIndex)) return null;
  }
  return member < 0 ? null : {edges, member, rootId:path.declaredRootId};
}

// Each outgoing row is charged once per phase, including rejected edge kinds.
// If even one source cannot be read in full its contents cannot justify a score.
export function stageReader(heap, table, ledger) {
  const m=heap.snapshot.meta, nw=m.node_fields.length, ew=m.edge_fields.length;
  const nf=Object.fromEntries(m.node_fields.map((key,i)=>[key,i])), ef=Object.fromEntries(m.edge_fields.map((key,i)=>[key,i]));
  const nt=m.node_types[nf.type], et=m.edge_types[ef.type], cache=new Map();
  const node=off=>({off,id:heap.nodes[off+nf.id],type:nt[heap.nodes[off+nf.type]],name:heap.strings[heap.nodes[off+nf.name]]});
  function outgoing(source) {
    if (cache.has(source.off)) return cache.get(source.off);
    const count=heap.nodes[source.off+nf.edge_count];
    if (count > ledger.limit-ledger.used) { ledger.denied++; return null; }
    ledger.used+=count;
    const start=table.starts[source.off/nw], edges=[];
    for (let e=start; e<start+count*ew; e+=ew) {
      const type=et[heap.edges[e+ef.type]], raw=heap.edges[e+ef.name_or_index];
      edges.push({type,name:type==='element'||type==='hidden'?raw:heap.strings[raw],to:node(heap.edges[e+ef.to_node])});
    }
    cache.set(source.off,edges);
    return edges;
  }
  const roots=table?new Map([...table.roots].map((id,i)=>[id,table.rootOffsets[i]])):null;
  return (template, visitMembers)=>{
    if (!table) return {observed:null,reason:'stage-index-budget'};
    const off=roots.get(template.rootId);
    let occupancy=null, memberIndex=null, boundFunction=null;
    if (off===undefined || off<0) return {observed:false,occupancy,reason:'declared-root-absent'};
    let current=node(off);
    for (const [i,expected] of template.edges.entries()) {
      if(current.id!==expected.source.id || current.type!==expected.source.type || current.name!==expected.source.name)
        return {observed:false,occupancy,reason:'source-shape-or-identity-changed'};
      const edges=outgoing(current);
      if(!edges)return {observed:null,occupancy,reason:'shared-slot-budget'};
      let matches;
      if(i===template.member){
        const members=edges.filter(e=>e.type==='element' && (ordinary(e.to)||e.to.type==='closure'));
        occupancy=new Set(members.map(e=>e.to.id)).size;
        if(visitMembers)visitMembers(current.id,edges,members);
        matches=members.filter(e=>e.to.id===expected.target.id);
        if(matches.length===1)memberIndex=matches[0].name;
      } else {
        matches=edges.filter(e=>e.type===expected.type && e.name===expected.nameOrIndex);
        if(expected.type==='property' && edges.some(e=>e.type==='property' &&
          (e.name==='get '+expected.nameOrIndex || e.name==='set '+expected.nameOrIndex)))
          return {observed:false,occupancy,reason:'ambiguous-accessor'};
      }
      if(matches.length!==1 || matches[0].to.id!==expected.target.id ||
        matches[0].to.type!==expected.target.type || matches[0].to.name!==expected.target.name)
        return {observed:false,occupancy,reason:'slot-or-target-not-reobserved'};
      if(i===template.edges.length-1) {
        const functions=edges.filter(e=>e.type==='internal' && e.name==='bound_function');
        if(functions.length!==1 || functions[0].to.type!=='closure')return {observed:false,occupancy,reason:'bound-function-unverified'};
        boundFunction=functions[0].to.id;
      }
      current=matches[0].to;
    }
    return {observed:true,occupancy,memberIndex,boundFunction};
  };
}
export function offlineExperiment(points, selection, roots, lookups, literalEdges, totalBudget, memberTurnover = false) {
  const identities={used:0,denied:0,ambiguous:0};
  const work=[], ledger={limit:Math.max(0,Math.min(maxSlots,totalBudget-literalEdges)),used:0,denied:0};
  const last=points.findLastIndex(p=>p.phase==='back');
  for (const group of selection.groups) for (const instance of group.instances) {
    if (instance.followup!=='present' || instance.observedBackCount<2)continue;
    const template=offlineTemplate(instance.path?.path??instance.path?.witnessPath,roots);
    if(template && template.edges.at(-1).target.id===instance.nodeId)work.push({id:instance.nodeId,template,stages:[]});
  }
  let stageReads=0, sharedReads=0;
  return {needsStages:work.length>0 && points.at(-1).phase==='followup',
    inspect(heap,i,shared){
      stageReads++; if(shared)sharedReads++;
      const read=stageReader(heap,lookups.stages[i],ledger);
      const collect=memberTurnover?checkpointCollections(identities):null;
      for(const w of work){
        let membership;
        const stage=read(w.template,collect?(holder,edges,members)=>{membership=collect(holder,edges,members);}:undefined);
        if(collect)stage.membership=membership;
        w.stages.push(stage);
      }
    },
    finish(ranked,unranked,recentGrowth) {
      const r4Count=ranked.length;
      const additions=[], outcomes=[], considered=new Map(unranked.filter(r=>r.reason==='no-supported-strong-path').map(r=>[r.nodeId,r]));
      for(const w of work) {
        const row=considered.get(w.id), final=w.stages[last], occupations=w.stages.map(s=>s.occupancy??null);
        const observations=w.stages.map(s=>s.observed===null?null:!!(s.observed && final?.observed && s.boundFunction===final.boundFunction));
        let consecutive=0;
        for(let i=last;i>=1 && points[i].phase==='back' && observations[i];i--)consecutive++;
        const growth=recentGrowth(occupations,last);
        const reason=!row?'existing-R4-decision':!w.stages.length?'followup-required':observations.includes(null)?'verification-budget':
          !observations[last]?'final-path-unverified':!observations.at(-1)?'followup-path-unverified':consecutive<2?'strong-path-not-repeated':
          growth===null?'holder-growth-not-sustained':null;
        outcomes.push({nodeId:w.id,reason,observations,occupancy:occupations,events:w.stages.map(s=>s.reason??null)});
        if(reason)continue;
        const {reason:prior,...base}=row;
        const edges=w.template.edges.map(e=>({sourceId:e.source.id,targetId:e.target.id,type:e.type,nameOrIndex:e.nameOrIndex}));
        additions.push({...base,status:'persistent-retention-lead',growthBasis:'offline-bound-member',rootId:w.template.rootId,
          holderId:edges.at(-1).sourceId,growthHolderId:edges[w.template.member].sourceId,growthOccupancy:occupations,consecutiveCloses:consecutive,
          recentGrowth:growth,observations,observedPath:{checkpoint:{phase:points[last].phase,cycle:points[last].cycle},edges,
            boundFunctionId:final.boundFunction,memberIndexByCheckpoint:w.stages.map((s,i)=>observations[i]?s.memberIndex:null)}});
      }
      const ids=new Set(additions.map(r=>r.nodeId));
      for(let i=unranked.length-1;i>=0;i--)if(ids.has(unranked[i].nodeId))unranked.splice(i,1);
      ranked.push(...additions.sort((a,b)=>b.consecutiveCloses-a.consecutiveCloses||b.recentGrowth-a.recentGrowth||a.nodeId-b.nodeId));
      const turnover=memberTurnover?promoteTurnover(ranked,unranked,work,points,last,r4Count,identities):null;
      return {...(turnover?{turnover}:{}),method:'offline-bound-member',eligibleTemplates:work.length,added:additions.length,outcomes,stageReads,sharedReads,
        indexBytes:lookups.bytes,indexByteLimit:maxIndexBytes,slotLimit:ledger.limit,examinedSlots:ledger.used,deniedSources:ledger.denied,
        literalEdges,combinedEdges:literalEdges+ledger.used,combinedLimit:totalBudget,
        interpretation:'One observed JavaScript data-slot route at the reported phases. Missing routes, other owners, registration intent and business lifetime remain unknown. Indices may move within the same collection. Additional rows follow the complete original R4 object order.'};
    }};
}
