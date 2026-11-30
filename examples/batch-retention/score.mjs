import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile,mkdir} from 'node:fs/promises';
import {join,resolve,relative} from 'node:path';
import {sha} from '../paired-lifecycle/collect.mjs';
export const json=async f=>JSON.parse(await readFile(f));
export const asHash=x=>sha(Buffer.from(JSON.stringify(x)));
const prior=resolve('../memory-lab-terminal-receipts');
export const engines={r4:resolve('../memory-lab-action-attribution/configs/r14-engines/r4'),r17:prior,conservative:resolve('.'),structural:resolve('.')};
const cutoffs=[1,3,10],shortEdge=e=>[e.source.id,e.type,e.nameOrIndex,e.target.id];
const tier=r=>r.batchScore?['b',r.batchScore.batches,r.batchScore.age].join('/'):
  ['r4',r.growthBasis==='registered-listener-cohort',r.consecutiveCloses,r.recentGrowth,r.growthBasis==='direct-holder'].join('/');
export async function lookupOracle(dir,win) {
  const oracle=await json(join(dir,'oracle.json')),s=await json(join(dir,'series.json')),overall=performance.now(),stages=[];
  const ids=new Set([...oracle.main,...oracle.side].filter(Boolean));
  for(const file of [...s.points.map(p=>p.path),'after-opportunity.heapsnapshot']){
    const b=await readFile(join(dir,file));assert.equal(sha(b),win.files[file]);const h=JSON.parse(b);
    const nf=h.snapshot.meta.node_fields,ef=h.snapshot.meta.edge_fields,nw=nf.length,ew=ef.length,
      idAt=nf.indexOf('id'),len=nf.indexOf('edge_count'),kind=ef.indexOf('type'),slot=ef.indexOf('name_or_index'),to=ef.indexOf('to_node'),types=h.snapshot.meta.edge_types[kind];
    const starts=new Uint32Array(h.snapshot.node_count+1),alive=[];let root=-1;
    for(let i=0;i<h.snapshot.node_count;i++){
      const node=i*nw,id=h.nodes[node+idAt];starts[i+1]=starts[i]+h.nodes[node+len];if(id===s.rootIds[0])root=i;if(ids.has(id))alive.push(id);
    }
    assert.ok(root>=0);
    function slots(i){const rows=[];for(let e=starts[i]*ew;e<starts[i+1]*ew;e+=ew){
      if(types[h.edges[e+kind]]==='property'){const name=h.strings[h.edges[e+slot]];if(name!=='__proto__')rows.push([name,h.edges[e+to]/nw]);}}return rows;}
    const rootSlots=new Map(slots(root));const lanes=['left','right'].map(n=>{
      assert.ok(rootSlots.has(n));return Object.fromEntries(slots(rootSlots.get(n)).map(([k,j])=>[k,h.nodes[j*nw+idAt]]));});
    stages.push({file,alive,lanes,bytes:b.length,nodes:h.snapshot.node_count,edges:h.snapshot.edge_count});
  }
  for(const [l,idsList] of [oracle.main,oracle.side].entries())for(const [j,id] of idsList.entries()){
    assert.equal(stages[j+1].lanes[l]['cell'+(j+1)]??null,id);
  }
  if(oracle.positive)for(const id of oracle.targets)for(const j of [5,6])assert.ok(stages[j].alive.includes(id)&&Object.values(stages[j].lanes[0]).includes(id));
  return {...oracle,stages,scorerMs:Math.round(performance.now()-overall)};
}
export function grade(raw,targets) {
  const rank=raw.retentionRanking,known=new Set(targets),instances=raw.groups.flatMap(g=>g.instances),selected=new Set(instances.map(o=>o.nodeId));
  const b=raw.batchRetention,original=new Map(),expanded=new Map(),decisions=new Map((b?.decisions??[]).map(d=>[d.id,d]));
  for(const o of instances){const p=o.path?.path??o.path?.witnessPath;if(p)original.set(JSON.stringify([p.declaredRootId,p.edges.map(shortEdge)]),o.nodeId);}
  let rawEdges=0;
  for(const r of b?.routes??[]){
    const pre=r.prefix.map(e=>[r.root,e.kind,e.slot,e.id]);
    for(const st of r.stages)for(const m of st.members){const k=JSON.stringify([r.root,[...pre,[r.holder,m.kind,m.slot,m.id]]]);expanded.set(k,m.id);rawEdges++;}
  }
  const newOnly=[...expanded].filter(([k])=>!original.has(k)),ranks=targets.map(id=>{
    const target=rank.ranked.find(x=>x.nodeId===id),ties=target?rank.ranked.filter(r=>tier(r)===tier(target)):[];
    const instance=instances.find(x=>x.nodeId===id),unranked=rank.unranked.find(x=>x.nodeId===id);
    return {id,selected:selected.has(id),position:target?.rank??null,tie:ties.length?[ties[0].rank,ties.at(-1).rank]:null,
      reason:decisions.get(id)?.reason??unranked?.reason??null,path:instance?.path?.outcome??null};});
  const nontarget=x=>x.filter(id=>!known.has(id)).length;
  const order=rank.ranked.map(x=>x.nodeId);
  return {targets:ranks,order,rankingHash:asHash(rank),orderHash:asHash(order),selectionHash:asHash([...selected].sort((a,b)=>a-b)),
    groups:raw.groups.length,objects:selected.size,peakFamily:Math.max(0,...raw.groups.map(g=>g.instances.length)),
    edges:raw.completeness.examinedEdges,anomaly:rank.anomalyAssessment.status,reason:b?.reason??raw.terminalReceipts?.reason??null,
    eligible:b?.decisions.filter(x=>x.eligible).map(x=>x.id)??[],unknownDecisions:b?.decisions.filter(x=>x.status==='unknown').length??0,
    work:b?.work??null,routeSummaries:b?.routes.map(r=>({root:r.root,holder:r.holder,prefix:r.prefix,reason:r.reason,first:r.survivingFirstBatches,
      occupancy:r.stages.map(s=>s.members.length),eligible:r.eligible.map(v=>v.id)}))??null,
    metrics:{denom:targets.length,selected:ranks.filter(x=>x.selected).length,hits:cutoffs.map(k=>ranks.filter(t=>t.tie&&t.tie[1]<=k).length),
      rr:ranks.reduce((n,t)=>n+(t.tie?1/t.tie[1]:0),0),review:cutoffs.map(k=>nontarget(order.slice(0,k))),
      baseNonTarget:nontarget([...original.values()]),extraNonTarget:nontarget(newOnly.map(x=>x[1])),extraAll:newOnly.length,
      visibleEvidenceNonTarget:nontarget([...expanded.values()]),evidencePaths:expanded.size,rawCheckpointRows:rawEdges,decisionRows:b?.decisions.length??0,
      normalDecisionRows:nontarget((b?.decisions??[]).map(x=>x.id))}};
}
export async function call(method,series,out,targets=[],opts={}){
  await mkdir(out,{recursive:true});const args=[join(engines[method],'src/cli.mjs'),'candidates','--series',resolve(series),'--output',resolve(out)];
  if(!opts.plain)args.push('--rank-retention');
  if(method==='r17'&&!opts.plain)args.push('--terminal-receipts');
  if(['conservative','structural'].includes(method)&&!opts.plain)args.push('--batch-retention');
  if(method==='structural'&&!opts.plain)args.push('--batch-order-diagnostic');
  const t=performance.now(),proc=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,timeout:90000,env:opts.env??process.env});
  const ms=Math.round(performance.now()-t);if(![0,2].includes(proc.status))return {status:'cli-failure',code:proc.status,error:proc.stderr||proc.stdout||proc.error?.message,ms};
  const control=JSON.parse(proc.stdout),raw=await json(control.resultPath),common={code:proc.status,ms,workerMs:raw.resources.elapsedMs,peakKiB:raw.resources.maxRssKiB,
    result:relative(resolve('.'),control.resultPath).replaceAll('\\','/'),argv:args};
  if(opts.plain)return {status:'produced',...common,raw};
  if(!raw.retentionRanking||!raw.groups)return {status:'no-ranking',...common,reason:raw.retentionRanking?.reason??raw.error?.code};
  return {status:'produced',...common,...grade(raw,targets)};
}
