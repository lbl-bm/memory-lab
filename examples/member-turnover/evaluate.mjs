import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const [outArg,split,parent='runs',mode='locked']=process.argv.slice(2);
const paths={
 history34:[['quality-v1','quality-repeat','../memory-lab-retention-quality/runs'],['browser-witness','browser-repeat','../memory-lab-browser-retention-witness/runs']],
 history56:[['review-primary','review-repeat','../memory-lab-registration-review/runs/isolated-action'],['dispatch-primary','dispatch-repeat','../memory-lab-dispatch-witness/runs']],
 history7:[['r7-primary','r7-repeat','../memory-lab-lifecycle-ranking/runs']],history8:[['r8-primary','r8-repeat','../memory-lab-offline-retention-paths/runs']],prefix:[['r9-primary','r9-repeat',parent]],full:[['r9-primary','r9-repeat',parent]]};
if(!outArg||!Object.hasOwn(paths,split)||!['locked','recapture'].includes(mode))throw Error('Usage: evaluate.mjs NEW_OUTPUT history34|history56|history7|history8|prefix|full [FRESH_PARENT] [locked|recapture]');
const out=resolve(outArg), sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse(await readFile(p,'utf8')), save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const prior=await json(new URL('../offline-paths/results.json',import.meta.url));
const planFile=new URL('plan.json',import.meta.url),plan=await json(planFile),impl='22bddc60f071fd6b5ec358b691d169b283117a9f';
const refs={r4:plan.r4,r7:plan.r7,r8:plan.r8,r9:impl,default:impl},engines={};
await mkdir(out);
for(const [method,commit] of Object.entries(refs)){
  const dir=join(out,method);await mkdir(dir);
  const pack=spawnSync('git',['archive','--format=tar',commit,'--','src','package.json'],{cwd:root,maxBuffer:8*1024**2,windowsHide:true});
  assert.equal(pack.status,0,String(pack.stderr));const unpack=spawnSync('tar',['-xf','-','-C',dir],{input:pack.stdout,windowsHide:true});
  assert.equal(unpack.status,0,String(unpack.stderr));engines[method]=join(dir,'src/cli.mjs');
}
async function verify(folder,files){for(const [file,digest] of Object.entries(files))assert.equal(sha(await readFile(join(folder,file))),digest,file);}
async function run(method,series,dst){
  const args=[engines[method],'candidates','--rank-retention','--series',series,'--output',join(dst,method)];
  if(method==='r7')args.push('--cleanup-opportunity');
  if(method==='r8')args.push('--offline-paths');
  if(method==='r9')args.push('--member-turnover');
  const start=performance.now();
  const p=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,timeout:120000,maxBuffer:8*1024**2});
  const info={exit:p.status,ms:Math.round(performance.now()-start)};
  await save(join(dst,method+'-invocation.json'),{...info,executable:process.execPath,args});
  if(![0,2].includes(p.status))return {...info,status:'process-failed',error:p.error?.message??p.stderr};
  try{const env=JSON.parse(p.stdout),report=await json(env.resultPath);assert.ok(report.retentionRanking);return {...info,status:'produced',report};}
  catch(e){return {...info,status:'no-usable-output',error:e.message};}
}
function tie(row){
  const b=row.growthBasis;if(b==='same-owner-member-turnover')return 'turnover/'+row.turnover.cohorts.length;
  if(b==='completed-cleanup-opportunity')return 'completed';
  const tier=b==='offline-bound-member'?3:b==='verified-dispatch-cohort'?2:b==='registered-listener-cohort'?1:0;
  return [tier,row.consecutiveCloses,row.recentGrowth,b==='direct-holder'].join('/');
}
function score(raw,spec,labels,presence){
  if(raw.status!=='produced')return raw;
  const {report,...info}=raw,r=report.retentionRanking,rows=[...r.ranked,...r.unranked],o=r.offlinePaths;
  const targets=labels.map((id,i)=>{
    const a=rows.find(v=>v.nodeId===id),peers=a?.rank?r.ranked.filter(v=>tie(v)===tie(a)):[],obs=o?.outcomes.find(v=>v.nodeId===id);
    return {id,positive:spec.positive[i],present:presence[i],selected:!!a,rank:a?.rank??null,tie:peers.length?[peers[0].rank,peers.at(-1).rank]:null,
      reason:a?.reason??null,basis:a?.growthBasis??null,turnover:a?.turnover??null,turnoverDecision:o?.turnover?.outcomes.find(v=>v.nodeId===id)??null,offlineReason:obs?.reason??null,
      state:a?.rank?'ranked':!presence[i]?'absent-at-followup':!a?'not-selected':a.reason==='no-supported-strong-path'?'selected-no-verified-path':'selected-other-unranked'};
  });
  const pos=targets.filter(t=>t.positive),neg=targets.filter(t=>!t.positive),at=(xs,k)=>xs.filter(t=>t.rank && t.rank<=k).length;
  const n=r.ranked.length,most=x=>x.reduce((a,b)=>a+b,0);
  const canonical={...report};delete canonical.resources;
  return {...info,reportStatus:report.status,unknown:r.anomalyAssessment.status==='unknown',rankStatus:r.status,ranked:n,order:r.ranked.map(v=>v.nodeId),
    selectedHash:sha(JSON.stringify(rows.map(v=>v.nodeId).sort((a,b)=>a-b))),orderedHash:sha(JSON.stringify(r.ranked.map(v=>v.nodeId))),
    evidenceHash:sha(JSON.stringify(canonical)),selected:r.scope.inspectedInstanceCount,groups:r.scope.selectedGroupCount,
    omittedGroups:r.scope.omittedGroupCount,omittedInGroups:r.scope.omittedInstanceCountInSelectedGroups,
    unrankedUnknown:r.unranked.filter(v=>v.status==='unknown').length,targets,
    allPromotions:r.ranked.filter(a=>a.turnover).map(a=>({id:a.nodeId,rank:a.rank,...a.turnover})),
    originalR8Order:o?.turnover?.originalR8Order??null,
    resources:{...report.resources,literalEdges:report.completeness.examinedEdges,totalEdgeLimit:report.completeness.pathEdgeBudget,
      incompleteLiteral:report.completeness.pathIncompleteCount,missingLiteral:report.completeness.pathUnavailableCount,
      ...(o?.turnover?{identityEntries:o.turnover.identityEntries,identityLimit:o.turnover.identityLimit,deniedCollections:o.turnover.deniedCollections,ambiguousCollections:o.turnover.ambiguousCollections}:{}),
      ...(o?{eligibleTemplates:o.eligibleTemplates,added:o.added,replaySlots:o.examinedSlots,deniedSources:o.deniedSources,slotLimit:o.slotLimit,
      indexBytes:o.indexBytes,stageReads:o.stageReads,sharedReads:o.sharedReads,combinedEdges:o.combinedEdges}: {})},
    cleanup:r.cleanupWitness?{status:r.cleanupWitness.status,reason:r.cleanupWitness.reason,matchedObjects:r.cleanupWitness.matchedObjects}:null,
    metrics:{positive:pos.length,selectedPositive:pos.filter(t=>t.selected).length,pathMissing:pos.filter(t=>t.state==='selected-no-verified-path').length,
      hit3:at(pos,3),hit10:at(pos,10),worstHit3:pos.filter(t=>t.tie&&t.tie[1]<=3).length,worstHit10:pos.filter(t=>t.tie&&t.tie[1]<=10).length,
      reciprocal:most(pos.map(t=>t.rank?1/t.rank:0)),worstReciprocal:most(pos.map(t=>t.tie?1/t.tie[1]:0)),
      negativeCase3:pos.length?0:Math.min(3,n),negativeCase10:pos.length?0:Math.min(10,n),
      normalLabels3:at(neg,3),normalLabels10:at(neg,10),nonTarget3:Math.min(3,n)-at(pos,3),nonTarget10:Math.min(10,n)-at(pos,10)}};
}
const sets=[];
for(const [primary,repeat,base] of paths[split])for(const name of [primary,repeat]){
  const folder=resolve(root,base,name),bytes=await readFile(join(folder,'freeze.json')),manifest=JSON.parse(bytes),digest=sha(bytes);
  const history=prior.sets.find(s=>s.name===name),horizon=history?'original':split;
  if(history)assert.equal(digest,history.manifestSha256);
  else{
    const normalized=b=>b.toString().replaceAll('\r\n','\n');
    const p=await readFile(planFile);assert.ok([sha(p),sha(normalized(p))].includes(manifest.planSha256));
    if(mode==='locked')assert.equal(normalized(bytes),normalized(await readFile(new URL('frozen-'+name.slice(3)+'.json',import.meta.url))));
  }
  const set={name,horizon,manifestSha256:digest,locked:!!history||mode==='locked',browser:manifest.browser,node:process.version,rows:[]};
  sets.push(set);await mkdir(join(out,name));
  for(const spec of history?.rows??plan.cases){
    const f=manifest.cases.find(c=>c.id===spec.id),dir=join(folder,spec.id),dst=join(out,name,spec.id);
    const row={id:spec.id,split:history?'historical':spec.split,form:spec.form,positive:spec.positive,source:spec.source??null,
      heaps:Object.keys(f?.files??{}).filter(k=>k.endsWith('.heapsnapshot')).length,boundFiles:Object.keys(f?.files??{}).length};
    set.rows.push(row);
    if(f?.status!=='frozen'){row.status=f?.status??'missing-capture';continue;}
    await verify(dir,f.files);await mkdir(dst);
    const seriesFile=join(dir,history?'series.json':horizon+'.json'),series=await json(seriesFile);
    if(!history)assert.deepEqual(Object.keys(series).sort(),['identity','points','rootIds','schemaVersion','selection']);
    row.seriesSha256=sha(await readFile(seriesFile));row.checkpoints=series.points.length;
    const raw={};for(const k of Object.keys(refs))raw[k]=await run(k,seriesFile,dst);
    await verify(dir,f.files);
    const oracle=await json(join(dir,'oracle.json')),labels=oracle.labels??[oracle.labelId];
    const presence=history?(oracle.presence??[oracle.present]):oracle.presence[horizon];
    assert.equal(labels.length,spec.positive.length);
    for(const k of Object.keys(refs))row[k]=score(raw[k],spec,labels,presence);
    row.status=Object.keys(refs).every(k=>row[k].status==='produced')?'paired':'unpaired';
    if(row.status==='paired'){
      row.sameSelection=new Set(Object.keys(refs).map(k=>row[k].selectedHash)).size===1;
      row.r4Prefix=row.r4.order.every((id,i)=>row.r9.order[i]===id);
      row.allR8Visible=row.r8.order.every(id=>row.r9.order.includes(id));
      row.internalR8Exact=JSON.stringify(row.r8.order)===JSON.stringify(row.r9.originalR8Order);
      row.defaultExact=row.r4.evidenceHash===row.default.evidenceHash;
      if(history)for(const k of ['r4','r7','r8'])assert.equal(row[k].orderedHash,spec[k].orderedHash);
      if(!history){
        const stages=horizon==='prefix'?oracle.stages.slice(0,7):oracle.stages;
        row.audit=row.r9.allPromotions.map(p=>auditPromotion(p,stages));
      }
    }
    console.log(name,horizon,spec.id,row.status);
  }
  await save(join(out,name,'scores.json'),set);
}
await save(join(out,'results.json'),{refs,sets});

function auditPromotion(proof,stages){
  const owner=i=>stages[i].owners.find(o=>o.collection===proof.collectionId);
  const statuses=[];
  for(const c of proof.cohorts){
    if(!owner(c.admissionCheckpoint-1)||!owner(c.admissionCheckpoint))return {id:proof.id,status:'outside-oracle-owner'};
    const members=i=>owner(i)?.members??[];
    const ids=i=>members(i).map(x=>x.member);
    const before=ids(c.admissionCheckpoint-1),after=ids(c.admissionCheckpoint);
    const actual=after.filter(x=>!before.includes(x)).sort((a,b)=>a-b);
    const admission=JSON.stringify(actual)===JSON.stringify(c.admitted.slice().sort((a,b)=>a-b));
    const route=stages.slice(c.admissionCheckpoint-1).every((_,j)=>members(j+c.admissionCheckpoint-1).some(v=>v.member===proof.memberId&&v.callback===proof.handlerId));
    const absent=c.admitted.every(x=>!ids(stages.length-2).includes(x)&&!ids(stages.length-1).includes(x));
    const left=c.departures.every(d=>d.ids.every(x=>ids(d.checkpoint-1).includes(x)&&!ids(d.checkpoint).includes(x)));
    const replacements=c.survivingReplacements.every(x=>c.departures.some(d=>!ids(d.checkpoint-1).includes(x)&&stages.slice(d.checkpoint).every((_,j)=>ids(d.checkpoint+j).includes(x))));
    statuses.push(admission&&route&&absent&&left&&replacements);
  }
  return {id:proof.id,status:statuses.every(Boolean)?'verified-against-independent-CDP-members':'contradicted',cohorts:statuses.length};
}
