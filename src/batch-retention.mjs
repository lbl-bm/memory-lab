import { createHash } from 'node:crypto';

const key = e => JSON.stringify([e.kind,e.slot,e.id]);
const digest = x => typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
const cleanEdge = e => ({kind:e.type,slot:e.nameOrIndex,id:e.target.id});
const dataEdge = e => e.source.type==='object' && e.target.type==='object' &&
  (e.type==='element' || (e.type==='property' && e.nameOrIndex!=='__proto__'));

export function validateRounds(s) {
  const w=s.batchWork, points=s.points;
  if (!w) return 'work-record-missing';
  if (w.version!==1 || !digest(w.recipe) || w.epoch!==s.identity?.epochId || !Array.isArray(w.points) ||
      w.points.length!==points.length || points.length<5 || points.at(-1).phase!=='followup') return 'unbound-round-series';
  let prior=0,units;
  const hashes=new Set();
  for (const [i,p] of points.entries()) {
    const q=w.points[i];
    if (!q || q.ordinal!==i || q.epoch!==w.epoch || q.recipe!==w.recipe || p.epochId!==w.epoch ||
        q.phase!==p.phase || q.cycle!==p.cycle || q.sha256!==p.sha256 || !digest(p.sha256) || hashes.has(p.sha256)) return 'checkpoint-binding-mismatch';
    hashes.add(p.sha256);
    if (q.taskAcks!==1 || q.frames!==2 || !Array.isArray(q.samples) || q.samples.length!==3) return 'quiet-check-missing';
    for (const a of q.samples) if (!Array.isArray(a) || a.length!==3 || !a.every(Number.isSafeInteger) ||
      a[0]<0 || a[0]!==a[1] || a[2]!==0 || a[0]!==q.samples[0][0]) return 'workflow-not-idle';
    const current=q.samples[0][0],delta=current-prior;
    if (p.phase==='back') {
      if (units===undefined) units=delta;
      if (delta!==units || delta<=0) return 'unequal-completed-work';
    } else if (delta!==0) return 'unexpected-completed-work';
    prior=current;
  }
  return null;
}

export function batchEvidence(series,diagnostic) {
  const points=series.points,limit=200000;
  const work={limit,literalEdges:0,charged:0,comparisons:0,edgeSlots:0,indexChecks:0,
    stages:points.map(()=>0),hashedBytes:0,hashedReads:0,extraHeapReads:0,extraIndexes:0};
  const proof={mode:diagnostic?'structural-order':'conservative',status:'unknown',reason:validateRounds(series),
    scope:'Finite membership on sampled rooted property/element paths. Future consumers and business lifetime remain unknown.',
    authority:'Caller-declared isolate and operation. Callback completions and task fences describe only this workflow.',routes:[],decisions:[],work};
  const stages=points.map(()=>new Map()),routes=new Map(),sources=new Set();
  let baseline;
  function reject(reason){proof.reason??=reason;}
  function debit(kind,n,stage) {
    if (proof.reason) return false;
    if (n>limit-work.literalEdges-work.charged){reject('shared-graph-budget-exhausted');return false;}
    work[kind]+=n; work.charged+=n;
    if(stage!==undefined)work.stages[stage]+=n;
    return true;
  }
  function bind(bytes,i) {
    if(proof.reason)return;
    work.hashedBytes+=bytes.length;work.hashedReads++;
    if(createHash('sha256').update(bytes).digest('hex')!==points[i].sha256)reject('heap-byte-mismatch');
  }
  function configure(selection,watched) {
    if(proof.reason)return;
    const candidates=selection.groups.flatMap(g=>g.instances);
    // Reserve all per-candidate classification, stable ordering and result lookups before examining any route.
    if(!debit('comparisons',candidates.length*(12+Math.ceil(Math.log2(candidates.length+1))*4)))return;
    for(const obj of candidates){
      const path=obj.path?.path??obj.path?.witnessPath,edges=path?.edges;
      if(!edges?.length||edges.length>2||!edges.every(dataEdge))continue;
      const root=path.declaredRootId,holder=edges.at(-1).source.id,prefix=edges.slice(0,-1).map(cleanEdge);
      const k=JSON.stringify([root,holder,prefix]);
      if(!routes.has(k))routes.set(k,{root,holder,prefix,targets:[]});
      routes.get(k).targets.push({id:obj.nodeId,edge:cleanEdge(edges.at(-1))});
      sources.add(root);sources.add(holder);
    }
    for(const id of sources){
      if(!watched.has(id))watched.set(id,{batchOnly:true,byTarget:new Map(),countChildren:false});
      watched.get(id).batch=true;
    }
  }
  function slice(i,id,edgeCount) {
    if(proof.reason)return null;
    if(edgeCount>128){reject('holder-slice-too-large');return null;}
    if(!debit('edgeSlots',edgeCount,i)||!debit('comparisons',edgeCount*3+1,i))return null;
    const list=[];stages[i].set(id,list);return list;
  }
  function analyzeRoute(route) {
    const {root,holder,prefix,targets}=route,row={root,holder,prefix,stages:[],eligible:[],reason:null};
    for(let i=0;i<stages.length;i++){
      const parent=stages[i].get(root),members=stages[i].get(holder);
      if(!parent||!members){row.reason='route-not-observed-at-every-checkpoint';return row;}
      if(!debit('comparisons',parent.length+members.length*6+2,i))return row;
      if(prefix.length&&!parent.some(e=>key(e)===key(prefix[0]))){row.reason='root-slot-changed';return row;}
      row.stages.push({phase:points[i].phase,cycle:points[i].cycle,members});
    }
    const samples=row.stages.map(s=>new Set(s.members.map(key))),all=new Map(),firstId=new Map(),ambiguous=new Set();
    for(const [i,s] of row.stages.entries()){
      const at=new Set();
      for(const e of s.members){
        all.set(key(e),e);
        if(!firstId.has(e.id))firstId.set(e.id,i);
        if(at.has(e.id))ambiguous.add(e.id);
        at.add(e.id);
      }
    }
    const backs=points.length-2,arrivals=new Map(),cohorts=new Set();
    const baselineCost=Math.ceil(Math.log2(baseline.size+1))+1;
    for(const [token,e] of all){
      if(!debit('indexChecks',baselineCost)||!debit('comparisons',2*samples.length+3))return row;
      if(baseline.has(e.id))continue;
      const seen=samples.map(s=>s.has(token)),first=seen.indexOf(true);
      if(ambiguous.has(e.id)||first!==firstId.get(e.id)||first<1||first>=backs||!seen.slice(first).every(Boolean))continue;
      cohorts.add(first);arrivals.set(token,first);
    }
    row.survivingFirstBatches=[...cohorts].sort((a,b)=>a-b);
    for(const t of targets){
      if(!debit('comparisons',3))return row;
      const first=arrivals.get(key(t.edge));
      if(first!==undefined&&cohorts.size>=2)row.eligible.push({id:t.id,slot:t.edge,first,batches:cohorts.size,age:backs-first+1});
    }
    row.reason=row.eligible.length?'future-consumption-unresolved':'insufficient-distinct-persistent-batches';
    return row;
  }
  function finish(ranking) {
    if(!proof.reason){
      if(!stages.some(s=>s.size))reject('no-reusable-watched-holder-observation');
      else for(const route of routes.values()){const row=analyzeRoute(route);row.reason??=proof.reason;proof.routes.push(row);if(proof.reason)break;}
    }
    const shortlist=new Map();
    if(!proof.reason)for(const r of proof.routes)for(const t of r.eligible)shortlist.set(t.id,t);
    const original=[...ranking.ranked,...ranking.unranked];
    for(const t of original)proof.decisions.push({id:t.nodeId,status:'unknown',reason:proof.reason??
      (shortlist.has(t.nodeId)?'future-consumption-unresolved':t.reason??'no-qualifying-batch-witness'),eligible:shortlist.has(t.nodeId)});
    let result=ranking;
    if(diagnostic&&shortlist.size){
      const promoted=original.filter(r=>shortlist.has(r.nodeId)).map(r=>{
        const {reason,...rest}=r;return {...rest,status:'persistent-retention-lead',batchScore:shortlist.get(r.nodeId)};
      }).sort((a,b)=>b.batchScore.batches-a.batchScore.batches||b.batchScore.age-a.batchScore.age||a.nodeId-b.nodeId);
      result={...ranking,status:'leads-found',ranked:[...promoted,...ranking.ranked.filter(r=>!shortlist.has(r.nodeId))]
        .map((r,i)=>({...r,rank:i+1})),unranked:ranking.unranked.filter(r=>!shortlist.has(r.nodeId))};
    }
    proof.reason??=shortlist.size?'future-consumption-unresolved':'no-qualifying-batch-witness';
    work.totalGraphWork=work.literalEdges+work.charged;
    return {proof,ranking:result};
  }
  return {proof,bind,configure,slice,finish,setBaseline(ids){baseline=ids;},setPathWork(n){work.literalEdges=n;},active:()=>!proof.reason};
}
