import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {json,hash,sum,cuts,legacy} from './grade.mjs';
const [runArg='runs',outArg='runs/published',historyArg,sourceArg=runArg]=process.argv.slice(2),root=resolve(runArg),out=resolve(outArg),sourceRoot=resolve(sourceArg);await mkdir(out,{recursive:true});
const rows=await json(join(root,'scored/scores.json')),timing=await json(join(root,'serial/timings.json')),checks=await json(join(root,'checks/checks.json')),
 isolated=await json(join(root,'no-oracle/isolation.json')),locked=await json('examples/family-exchange/inputs.json'),oldLocked=await json('examples/active-drain/inputs.json');
const history=(await Promise.all([0,1,2].map(n=>json(join(historyArg?resolve(historyArg):join(root,'history'),'history-'+n+'.json'))))).flat();
function range(xs){if(!xs.length)return null;const v=xs.toSorted((a,b)=>a-b);return {n:v.length,min:v[0],p50:(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2,p95:v[Math.ceil(.95*v.length)-1],max:v.at(-1),total:sum(v)};}
function merge(xs){
 if(xs.some(x=>!x))return null;const n=sum(xs.map(x=>x.n)),rr=sum(xs.map(x=>x.rr)),hits=cuts.map((_,i)=>sum(xs.map(x=>x.hits[i])));
 return {n,hits,mrr:n?rr/n:null,nonTarget:cuts.map((_,i)=>sum(xs.map(x=>x.nonTarget[i])))};
}
const summary={},costs={};
for(const set of ['r19','new'])for(const rep of ['a','b']){
 const cohort=rows.filter(r=>r.set===set&&r.rep===rep),stats={};
 for(const name of ['r4','r19','fixed','exchange']){
  const ms=cohort.map(r=>r.methods[name]);assert.ok(ms.every(x=>x.status==='produced'));
  stats[name]={anomaly:merge(ms.map(m=>m.objectScore)),attribution:merge(ms.map(m=>m.actionScore)),
   selectedQualified:sum(cohort.map(r=>r.oracle.qualified.filter(id=>r.methods[name].selection.some(x=>x.id===id)).length)),
   normalActionLeads:sum(ms.map(m=>m.normalActionLeads??0)),normalLocalLiteralPaths:sum(ms.map(m=>m.expanded.nonAnomalyLiteral)),allLocalLiteralPaths:sum(ms.map(m=>m.literalPaths.length)),
   expandedRows:sum(ms.map(m=>m.expanded.records)),requiredLocal:sum(ms.map(m=>m.expanded.required)),
   requiredLocalNonAnomaly:sum(ms.map(m=>m.expanded.requiredNonAnomaly)),requiredLocalNonQualified:sum(ms.map(m=>m.expanded.requiredNonQualified)),
   auditRowsExposed:name==='exchange'?sum(cohort.map(r=>r.change.exchangeAuditRows)):0,
   graphWork:range(ms.map(x=>x.work.totalGraphWork)),coldCliMs:range(ms.map(x=>x.ms)),workerKiB:range(ms.map(x=>x.rssKiB)),
   fullOrdinaryHeapReads:range(ms.flatMap(x=>x.ordinaryIO?[x.ordinaryIO.heapReads]:[])),anomalyUnknown:ms.filter(m=>m.anomalyAssessment==='unknown').length,
   actionUnknown:ms.filter(m=>m.evidence.finalStatus==='unknown').length,groups:range(ms.map(m=>m.groups)),objects:range(ms.map(m=>m.selection.length))};
 }
 const exchange=cohort.filter(r=>r.methods.exchange.exchange.status==='exchanged'),deltas=exchange.map(r=>r.change);
 summary[set+'-'+rep]={n:cohort.length,methods:stats,exchanges:exchange.length,displaced:sum(deltas.map(d=>d.displaced.length)),added:sum(deltas.map(d=>d.added.length)),
  trueAnomalyEjections:deltas.flatMap(d=>d.displaced.filter(x=>x.trueAnomaly)),rankedEjections:sum(deltas.map(d=>d.displaced.filter(x=>x.oldObject.rank!==null).length)),
  noRankEjections:sum(deltas.map(d=>d.displaced.filter(x=>x.oldObject.rank===null).length)),lostPreviouslyRankedAnomalies:deltas.flatMap(d=>d.historyHitsLost),
  normalPathsEntered:sum(cohort.map(r=>r.change.normalPathEntered)),normalPathsLeft:sum(cohort.map(r=>r.change.normalPathLeft)),
  exchangeCharge:range(exchange.map(r=>r.methods.exchange.exchange.charged)),newSourceFallback:cohort.filter(r=>r.methods.r19.evidence.reason==='listener-observation-capability-unavailable'||r.methods.r19.evidence.reason==='unreviewed-writer-scope').length};
 const arm={};for(const a of ['usual','reference']){
  const ss=cohort.map(r=>r.acquisition[a]);arm[a]={elapsedMs:range(ss.map(x=>x.wallMs)),physicalHeaps:sum(ss.map(x=>x.physicalHeaps)),savedHeaps:sum(ss.map(x=>x.savedHeaps)),
   bytes:sum(ss.map(x=>x.heapBytes)),localCalls:sum(ss.map(x=>x.localCalls)),localWireBytes:sum(ss.map(x=>x.localWireBytes)),observerPeakKiB:Math.max(...ss.map(x=>x.collectorPeakKiB)),browserIndividualPeakKiB:Math.max(...ss.map(x=>x.browserIndividualPeakKiB))};
 }
 const spans=await Promise.all(cohort.map(async r=>{const dir=join(set==='r19'?join(legacy,'runs'):sourceRoot,rep,r.id);return [(await stat(join(dir,'evaluation-only.json'))).birthtimeMs,(await stat(join(dir,'pair.json'))).mtimeMs];}));
 costs[set+'-'+rep]={arm,pairWallMs:range(cohort.map(r=>r.pairWallMs)),batchWallMs:Math.max(...spans.map(x=>x[1]))-Math.min(...spans.map(x=>x[0])),replay:set==='r19'};
}
const historySummary={};for(const set of [...new Set(history.map(x=>x.set))]){
 const hs=history.filter(x=>x.set===set),produced=hs.filter(x=>x.status==='produced'),n=sum(hs.map(x=>x.n));
 const targetRows=hs.flatMap(x=>x.targets??[]),cond=hs.flatMap(x=>x.priorConditional??[]);
 const oldHits=cuts.map(k=>targetRows.filter(t=>t.tie&&t.tie[1]<=k).length),oldRr=sum(targetRows.map(t=>t.tie?1/t.tie[1]:0));
 const hits=cuts.map((k,i)=>sum(produced.map(x=>x.current.hits[i]))),rr=sum(produced.map(x=>x.current.rr));
 historySummary[set]={windows:hs.length,produced:produced.length,n,oldHits,hits,oldMRR:n?oldRr/n:null,mrr:n?rr/n:null,
  exactRanking:produced.filter(x=>x.sameRank).length,exactSelection:produced.filter(x=>x.sameSelection).length,
  exchangeCount:produced.filter(x=>x.added.length).length,priorConditionalTargets:cond.length,priorConditionalHits:cuts.map(k=>cond.filter(t=>t.tie&&t.tie[1]<=k).length),
  archivedConditionalHitsAbsentFromCurrent:hs.flatMap(x=>(x.priorConditional??[]).filter(t=>t.tie&&!x.current?.targets?.find(z=>z.id===t.id)?.tie).map(t=>({id:t.id,key:x.key,rep:x.rep,oldTie:t.tie}))),
  failed:hs.filter(x=>x.status!=='produced').map(x=>({rep:x.rep,key:x.key,n:x.n,reason:x.reason}))};
}
const byMethod={};for(const method of ['fixed','exchange']){const t=timing.filter(x=>x.method===method);
 byMethod[method]={n:t.length,ms:range(t.map(x=>x.ms)),rssKiB:range(t.map(x=>x.peakKiB)),graph:range(t.map(x=>x.work))};}
function compactMethod(m){
 const {selection,literalPaths,objectOrder,exchange,...rest}=m;
 return {...rest,selectedCount:selection.length,rankedRows:objectOrder.map(x=>[x.id,x.tier]),literalPaths:literalPaths.length,literalPathHash:hash(literalPaths),
   selectedFamilies:Object.fromEntries([...new Set(selection.map(x=>x.family))].map(f=>[f,selection.filter(x=>x.family===f).map(x=>x.id)])),exchange};
}
const cases=rows.map(r=>({...r,methods:Object.fromEntries(Object.entries(r.methods).map(([k,m])=>[k,compactMethod(m)]))}));
const archived=history.map(x=>({...x,heapDigests:x.heapDigests?{n:x.heapDigests.length,sha256:hash(x.heapDigests)}:null}));
const report={schema:'memory-lab-four-seat-exchange/1',plan:'f6927ede0504fa1cd7d6c3b93a45a4993a4619b0',implementation:locked.engine,heldoutFreeze:'d43c51db5f8c471fed1886a04e68e8e094c83403',r19:'2c1f593189c4e0cc60a0e9b7bf7427d65ff83d81',accepted:'bf4010cbd2e2352be84d0b52c4109aa41fa093e5',
 runtime:{node:process.version,browser:(await json(join(sourceRoot,'a/omission/usual/capture.json'))).profile},
 bounds:{groups:16,objects:64,perGroup:8,totalGraph:200000,exchangeWork:4096},inputs:{r19Files:oldLocked.files,newFiles:locked.files,newLock:sha(await readFile('examples/family-exchange/inputs.json')),r19Lock:locked.original},
 metrics:'Worst tie rank for hits and reciprocal rank, miss=0, per original object. Attribution targets and abnormal-object targets are scored independently. R4 has no action list. Raw local membership marks are unordered. Comparison of ordinary and expanded review includes newly visible and disappearing paths and all eight exchange identities.',
 attributionGainBothRepeats:['a','b'].every(rep=>summary['new-'+rep].methods.exchange.attribution.hits[0]>summary['new-'+rep].methods.fixed.attribution.hits[0]),
 adopted:false,decision:'Reject adoption. Receiver attribution can be recovered, but a previously ranked independent acknowledged ticket is evicted. A successful normal drain is still a legitimate effect. Close the general anomaly-ranking experiment and retain the R4 default.',
 historySummary,summary,costs,cases,history:archived,serial:{byMethod,runs:timing},checks,oracleIsolation:isolated,
 correctnessOnly:{branch:'fix/isolated-bounded-edge-scheduler',commit:'54903ea306b22281ab324df7e30cf64b08c56142',source:'b318fbf1c60bfc7c6d38e1c48ec91839fcc96eaa',priorTests:[8,8],merged:false}};
await save(join(out,'results.json'),report);
const table=['# R20 case results','','Each cell lists Hit@1 / Hit@3 / Hit@10, target count and conservative MRR. The former decision is the fixed-selection control on the identical source and receipt. The machine report also includes exact R4, frozen R19, all old and new IDs, tie intervals, original unranked status, disappeared and newly visible paths, and CLI file digests.','','| Set / repeat | Case | Fixed → four-seat attribution | Fixed → four-seat abnormal objects | Added / displaced | Previously ranked true victim | Normal paths entered / left | Local required + exchange audit | Graph units |','|---|---|---|---|---:|---|---:|---:|---:|'];
const cell=x=>x.hits.join('/')+' of '+x.n+', '+(x.mrr===null?'n/a':x.mrr.toFixed(4));
for(const r of cases){const a=r.methods.fixed,b=r.methods.exchange,d=r.change;
 table.push('| '+[r.set+'/'+r.rep,r.id,cell(a.actionScore)+' → '+cell(b.actionScore),cell(a.objectScore)+' → '+cell(b.objectScore),
 d.added.length+' / '+d.displaced.length,d.displaced.filter(x=>x.trueAnomaly&&x.oldObject.rank).map(x=>'#'+x.id+' @'+x.oldObject.tie.join('–')).join(', ')||'—',
 d.normalPathEntered+' / '+d.normalPathLeft,b.expanded.required+' + '+d.exchangeAuditRows,b.work.totalGraphWork].join(' | ')+' |');}
table.push('','## Review and actual cost','','The top columns count independently non-target objects in the first 1/3/10 exploratory slots. The review columns count all original local rows, the subset requiring judgment, additional exchange identities, and new action leads. The columns overlap and are not deduplicated. Timings use fresh CLI processes. The separate serial control in results.json avoids contention between comparison workers.','','| Set / repeat | Case | Non-target Top1/3/10 fixed to exchange | Local rows / judgment / exchange audit / lead | Cold ms fixed to exchange | Graph units fixed to exchange | Ordinary heap parses fixed to exchange | Pair acquisition ms |','|---|---|---|---:|---:|---:|---:|---:|');
for(const r of cases){
 const f=r.methods.fixed,e=r.methods.exchange,pair=(a,b)=>a+' to '+b;
 table.push('| '+[r.set+'/'+r.rep,r.id,pair(f.objectScore.nonTarget.join('/'),e.objectScore.nonTarget.join('/')),
  [e.expanded.records,e.expanded.required,r.change.exchangeAuditRows,e.actionIds.length].join(' / '),
  pair(Math.round(f.ms),Math.round(e.ms)),pair(f.work.totalGraphWork,e.work.totalGraphWork),
  pair(f.ordinaryIO.heapReads,e.ordinaryIO.heapReads),Math.round(r.pairWallMs)].join(' | ')+' |');
}
await writeFile(join(out,'case-results.md'),table.join('\n')+'\n',{flag:'wx'});
const evictions=['# Every changed seat','','Old and new positions below use the ordinary exploratory object list. A dash means the object had no ranked position. The action receiver list is separate.','','| Set / repeat | Case | Side | ID | Family | Old rank (tie) | New rank (tie) | Independently abnormal | Qualified action |','|---|---|---|---:|---|---:|---:|---|---|'];
for(const r of cases)for(const key of ['displaced','added'])for(const x of r.change[key]){
 const f=t=>t.rank===null?'—':t.rank+' ('+t.tie.join('–')+')';
 evictions.push('| '+[r.set+'/'+r.rep,r.id,key,x.id,x.family,f(x.oldObject),f(x.newObject),x.trueAnomaly?'yes':'no',x.qualifiedAction?'yes':'no'].join(' | ')+' |');}
await writeFile(join(out,'seats.md'),evictions.join('\n')+'\n',{flag:'wx'});
console.log(Object.keys(summary),Object.values(historySummary).map(x=>[x.windows,x.produced,x.exactRanking,x.exactSelection]));
