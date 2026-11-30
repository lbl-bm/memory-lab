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
 history7:[['r7-primary','r7-repeat','../memory-lab-lifecycle-ranking/runs']],fresh:[['r8-primary','r8-repeat',parent]]};
if(!outArg||!Object.hasOwn(paths,split)||!['locked','recapture'].includes(mode))throw Error('Usage: evaluate.mjs NEW_OUTPUT history34|history56|history7|fresh [FRESH_PARENT] [locked|recapture]');
const out=resolve(outArg), sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse(await readFile(p,'utf8')), save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const prior=await json(new URL('../cleanup-opportunity/results.json',import.meta.url));
const planFile=new URL('plan.json',import.meta.url),plan=await json(planFile),impl='9368183fda802cbfd2bbff56af3f3a2d6d927fbb';
const refs={r4:plan.r4,r7:plan.r7,r8:impl,default:impl},engines={};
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
  const start=performance.now();
  const p=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,timeout:120000,maxBuffer:8*1024**2});
  const info={exit:p.status,ms:Math.round(performance.now()-start)};
  await save(join(dst,method+'-invocation.json'),{...info,executable:process.execPath,args});
  if(![0,2].includes(p.status))return {...info,status:'process-failed',error:p.error?.message??p.stderr};
  try{const env=JSON.parse(p.stdout),report=await json(env.resultPath);assert.ok(report.retentionRanking);return {...info,status:'produced',report};}
  catch(e){return {...info,status:'no-usable-output',error:e.message};}
}
function tie(row){
  const b=row.growthBasis;if(b==='completed-cleanup-opportunity')return 'completed';
  const tier=b==='offline-bound-member'?3:b==='verified-dispatch-cohort'?2:b==='registered-listener-cohort'?1:0;
  return [tier,row.consecutiveCloses,row.recentGrowth,b==='direct-holder'].join('/');
}
function score(raw,spec,labels,presence){
  if(raw.status!=='produced')return raw;
  const {report,...info}=raw,r=report.retentionRanking,rows=[...r.ranked,...r.unranked],o=r.offlinePaths;
  const targets=labels.map((id,i)=>{
    const a=rows.find(v=>v.nodeId===id),peers=a?.rank?r.ranked.filter(v=>tie(v)===tie(a)):[],obs=o?.outcomes.find(v=>v.nodeId===id);
    return {id,positive:spec.positive[i],present:presence[i],selected:!!a,rank:a?.rank??null,tie:peers.length?[peers[0].rank,peers.at(-1).rank]:null,
      reason:a?.reason??null,basis:a?.growthBasis??null,offlineEvidence:obs??null,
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
    resources:{...report.resources,literalEdges:report.completeness.examinedEdges,totalEdgeLimit:report.completeness.pathEdgeBudget,
      incompleteLiteral:report.completeness.pathIncompleteCount,missingLiteral:report.completeness.pathUnavailableCount,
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
for(const [single,repeat,base] of paths[split])for(const name of [single,repeat]){
  const folder=resolve(root,base,name),bytes=await readFile(join(folder,'freeze.json')),manifest=JSON.parse(bytes),digest=sha(bytes);
  const history=prior.sets.find(s=>s.name===name);
  if(history)assert.equal(digest,history.manifestSha256);
  else {
    const normalize=b=>b.toString().replaceAll('\r\n','\n');
    const p=await readFile(planFile);assert.ok([sha(p),sha(normalize(p))].includes(manifest.planSha256));
    if(mode==='locked'){const v=await readFile(new URL('frozen-'+name.slice(3)+'.json',import.meta.url));assert.equal(normalize(bytes),normalize(v));}
  }
  const set={name,manifestSha256:digest,browser:manifest.browser,node:process.version,locked:!!history||mode==='locked',setspec:history?'historical':'new',rows:[]};
  sets.push(set);await mkdir(join(out,name));
  for(const spec of history?.rows??plan.cases){
    const f=manifest.cases.find(v=>v.id===spec.id),dir=join(folder,spec.id),dst=join(out,name,spec.id);
    const row={id:spec.id,split:history?'historical':spec.split,form:spec.form??spec.kind,positive:spec.positive,
      heaps:Object.keys(f?.files??{}).filter(k=>k.endsWith('.heapsnapshot')).length,boundFiles:Object.keys(f?.files??{}).length};
    set.rows.push(row);if(f?.status!=='frozen'){row.status=f?.status??'no-capture';continue;}
    await verify(dir,f.files);await mkdir(dst);
    const series=await json(join(dir,'series.json'));
    row.inputs={listenerInventory:!!series.listenerInventory,cleanup:!!series.cleanupEvidence,probeAccounting:series.points.some(p=>!!p.probeAccountingPath),
      points:series.points.length,roots:series.rootIds.length,selection:series.selection};
    const raw={};for(const w of Object.keys(refs))raw[w]=await run(w,join(dir,'series.json'),dst);
    await verify(dir,f.files);
    // Only the independent scorer decodes the labels, after all four CLI calls. Earlier integrity checks hash bytes only.
    const oracle=await json(join(dir,'oracle.json')),labels=oracle.labels??[oracle.labelId],presence=oracle.presence??[oracle.present];
    assert.equal(labels.length,spec.positive.length);
    for(const w of Object.keys(refs))row[w]=score(raw[w],spec,labels,presence);
    row.status=Object.keys(refs).every(w=>row[w].status==='produced')?'paired':'unpaired';
    if(row.status==='paired'){
      row.sameSelection=new Set(Object.keys(refs).map(w=>row[w].selectedHash)).size===1;
      row.r4Prefix=row.r4.order.every((id,i)=>row.r8.order[i]===id);
      row.defaultOrderSame=row.r4.orderedHash===row.default.orderedHash;
      row.defaultEvidenceSame=row.r4.evidenceHash===row.default.evidenceHash;
      if(history){assert.equal(row.r4.orderedHash,spec.r4.orderedHash);assert.equal(row.r7.orderedHash,spec.r7.orderedHash);}
    }
    if(!history)row.functional={presence,response:oracle.response,followup:oracle.lastResponse,captureMs:oracle.ms};
    console.log(name,spec.id,row.status);
  }
  await save(join(out,name,'scores.json'),set);
}
await save(join(out,'results.json'),{refs,sets});
