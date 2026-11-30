import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { review } from './review.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const [outArg,filter='all',freshRoot='runs/isolated-action']=process.argv.slice(2);
if(!outArg || !['all','frozen','new'].includes(filter)) throw Error('Usage: node evaluate.mjs NEW_OUTPUT [all|frozen|new] [FRESH_DATA_PARENT]');
const out=resolve(outArg), read=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,obj)=>writeFile(p,JSON.stringify(obj,null,2)+'\n',{flag:'wx'});
const sha=b=>createHash('sha256').update(b).digest('hex');
const planBytes=await readFile(new URL('./plan.json',import.meta.url)),plan=JSON.parse(planBytes);
const normalizedHash=bytes=>sha(bytes.toString('utf8').replaceAll('\r\n','\n'));
const previous=await read(new URL('../browser-witness/comparison.json',import.meta.url));
const r3=await read(new URL('../ranking-quality/plan.json',import.meta.url)),r4=await read(new URL('../browser-witness/plan.json',import.meta.url));
await mkdir(out,{recursive:false});
const engine=join(out,'engine');await mkdir(engine);
const archive=spawnSync('git',['archive','--format=tar',plan.baseline,'--','src','package.json'],{cwd:root,maxBuffer:8*1024**2,windowsHide:true});
if(archive.status!==0)throw Error(archive.stderr.toString());
const unpack=spawnSync('tar',['-xf','-','-C',engine],{input:archive.stdout,windowsHide:true});
if(unpack.status!==0)throw Error(unpack.stderr.toString());
const datasets=[
  ['quality-v1','../memory-lab-retention-quality/runs',r3],['quality-repeat','../memory-lab-retention-quality/runs',r3],
  ['browser-witness','../memory-lab-browser-retention-witness/runs',r4],['browser-repeat','../memory-lab-browser-retention-witness/runs',r4],
  ['review-primary',freshRoot,plan],['review-repeat',freshRoot,plan]
];
async function verify(folder,files){for(const [name,digest] of Object.entries(files))if(sha(await readFile(join(folder,name)))!==digest)throw Error('Frozen byte changed '+join(folder,name));}
function scores(labels,groupIds,k){
  const ranks=labels.map(id=>groupIds.findIndex(g=>g.includes(id))+1);
  const present=ranks.filter(r=>r && r<=k), representatives=labels.filter(id=>groupIds.slice(0,k).some(g=>g[0]===id)).length;
  return {distinct: new Set(present).size,any:present.length,representatives,childrenOnly:present.length-representatives};
}
function result(labels,groups) {
  const ranks=labels.map(id=>groups.findIndex(g=>g.includes(id))+1), distinct=[...new Set(ranks.filter(Boolean))];
  const first=distinct.length?Math.min(...distinct):null;
  return {ranks:ranks.map(r=>r||null),first,reciprocal:first?1/first:0,distinctReciprocalSum:distinct.reduce((s,n)=>s+1/n,0),
    at3:scores(labels,groups,3),at10:scores(labels,groups,10),review3:Math.min(3,groups.length),review10:Math.min(10,groups.length),
    expanded3:groups.slice(0,3).reduce((s,g)=>s+g.length,0),expanded10:groups.slice(0,10).reduce((s,g)=>s+g.length,0)};
}
function boundImplementations(heap,entries) {
  const wanted=new Set(entries.map(r=>r.observedPath?.registration?.originalHandlerId)), found=new Map();
  const m=heap.snapshot.meta,nf=m.node_fields,ef=m.edge_fields,nw=nf.length,ew=ef.length,ni=nf.indexOf('id'),nc=nf.indexOf('edge_count'),nn=nf.indexOf('name'),nt=nf.indexOf('type'),to=ef.indexOf('to_node'),et=ef.indexOf('type'),en=ef.indexOf('name_or_index');
  for(let n=0,e=0;n<heap.nodes.length;n+=nw){const stop=e+ew*heap.nodes[n+nc],i=heap.nodes[n+ni];
    if(wanted.has(i)&&m.node_types[nt][heap.nodes[n+nt]]==='closure'&&heap.strings[heap.nodes[n+nn]]==='native_bind'){
      const matches=[];for(let j=e;j<stop;j+=ew)if(m.edge_types[et][heap.edges[j+et]]==='internal'&&heap.strings[heap.edges[j+en]]==='bound_function'){
        const t=heap.edges[j+to];if(m.node_types[nt][heap.nodes[t+nt]]==='closure')matches.push(heap.nodes[t+ni]);
      }
      if(matches.length===1)found.set(i,matches[0]);
    }e=stop;
  }return found;
}
const resultSets=[];
for(const [name,base,specs] of datasets){
  const fresh=specs===plan;
  if((filter==='new'&&!fresh)||(filter==='frozen'&&fresh))continue;
  const dir=resolve(root,base,name),fb=await readFile(join(dir,'freeze.json')),freeze=JSON.parse(fb),digest=sha(fb);
  const historical=previous.groups.find(g=>g.manifestSha256===digest);
  if(!fresh&&plan.frozen[name]!==digest)throw Error('Unknown historical freeze');
  if(fresh && ![sha(planBytes),normalizedHash(planBytes)].includes(freeze.planSha256))throw Error('Capture protocol changed');
  if(fresh && freshRoot==='runs/isolated-action'){
    const locked=await readFile(new URL(name==='review-primary'?'./frozen-primary.json':'./frozen-repeat.json',import.meta.url));
    if(![sha(locked),normalizedHash(locked)].includes(digest))throw Error('New capture differs from the frozen byte manifest');
  }
  const set={name,manifestSha256:digest,baseline:plan.baseline,browser:freeze.browser,node:process.version,rows:[]};resultSets.push(set);
  await mkdir(join(out,name));
  for(const record of specs.cases){
    const id=record.id,folder=join(dir,id),dest=join(out,name,id),f=freeze.cases.find(c=>c.id===id);
    const row={id,positive:record.positive,kind:record.kind,split:record.split};set.rows.push(row);
    if(f?.status!=='frozen'){row.run=f?.status??'missing-capture';continue;}
    await verify(folder,f.files);await mkdir(dest);
    const series=join(folder,'series.json'),argv=[join(engine,'src/cli.mjs'),'candidates','--rank-retention','--series',series,'--output',dest];
    const start=performance.now(),p=spawnSync(process.execPath,argv,{cwd:root,encoding:'utf8',timeout:100000,maxBuffer:8*1024**2,windowsHide:true});
    row.objectMs=Math.round(performance.now()-start);row.exit=p.status;
    await save(join(dest,'invocation.json'),{argv,executable:process.execPath,exit:p.status,ms:row.objectMs});
    if(![0,2].includes(p.status)){row.run='cli-failed';row.error=p.error?.message??p.stderr;continue;}
    try {
      const envelope=JSON.parse(p.stdout),report=await read(envelope.resultPath),rank=report.retentionRanking;
      const t=performance.now(),view=await review(series,envelope.resultPath,fresh?join(folder,'release.json'):null);
      row.groupMs=Math.round(performance.now()-t);await save(join(dest,'review.json'),view);
      // Only the scorer sees labels, known workload identifiers and source diagnostics.
      const oracle=await read(join(folder,'oracle.json')),labels=oracle.labels??[oracle.labelId],presence=oracle.presence??[oracle.present];
      const objects=rank.ranked.map(x=>[x.nodeId]),groups=view.groups.map(g=>g.children.map(x=>x.nodeId));
      const flat=groups.flat().sort((a,b)=>a-b);
      if(JSON.stringify(flat)!==JSON.stringify(objects.flat().sort((a,b)=>a-b)))throw Error('Review lost or duplicated an object');
      const a=result(labels,objects),b=result(labels,groups);
      const historic=historical?.cases.find(r=>r.id===id)?.after;
      if(historic && sha(JSON.stringify(rank.ranked.map(r=>r.nodeId)))!==historic.rankedIdSha256)throw Error('R4 ranking drift');
      const selected=[...rank.ranked,...rank.unranked];
      Object.assign(row,{run:'produced',reportStatus:report.status,anomaly:rank.anomalyAssessment.status,object:a,group:b,labels,presence,
        labelStatus:labels.map((v,i)=>!presence[i]?'absent-at-final':a.ranks[i]?'ranked':selected.some(r=>r.nodeId===v)?'selected-unranked':'not-selected'),
        labelReason:labels.map(v=>selected.find(r=>r.nodeId===v)?.reason??null),scope:rank.scope,unknownRows:rank.unranked.filter(r=>r.status==='unknown').length,
        sortedObjects:objects.flat(),groupMembership:groups,groupReasons:view.groups.map(g=>g.reason),folded:view.folded,releaseStatus:view.status,releaseReason:view.reason,
        orderedHash:sha(JSON.stringify(objects.flat())),historicOrderVerified:Boolean(historic)});
      if((id==='D05'&&specs===r4)||fresh) {
        const manifest=await read(series),last=manifest.points.at(-1),map=boundImplementations(await read(join(folder,last.path)),rank.ranked);
        const diag=fresh?await read(join(folder,'diagnostics.json')):null;
        const proxy=new Map(),members=[];
        for(const r of rank.ranked){
          const reg=r.observedPath?.registration,fn=map.get(reg?.originalHandlerId);
          const site=diag?.origins.find(e=>e.handlerId===reg?.originalHandlerId&&e.type===reg?.eventType)?.frames??null;
          const k=fn!==undefined?JSON.stringify([reg.rootId,reg.eventType,reg.capture,fn,site]):'individual-'+r.nodeId;
          if(!proxy.has(k))proxy.set(k,[]);proxy.get(k).push(r.nodeId);
          members.push({nodeId:r.nodeId,event:reg?.eventType,owner:reg?.rootId,handler:reg?.originalHandlerId,boundTarget:fn,sourceFrames:site});
        }
        row.sourceDiagnostic={members,effects:diag?.effects??null,proxy:result(labels,[...proxy.values()]),proxyGroups:[...proxy.values()]};
      }
      await verify(folder,f.files);
    }catch(e){row.run='unusable-output';row.error=e.message;}
    console.log(name,id,row.run,row.object?.ranks??'',row.folded??'',row.error??'');
  }
  await save(join(out,name,'scores.json'),set);
}
await save(join(out,'results.json'),{sets:resultSets});
