import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {json,save,plan} from './common.mjs';
import {summarize,comparison,successful,targetStage,value,distribution} from './metrics.mjs';
import {digest} from '../paired-lifecycle/score.mjs';
const [arg,outArg,rawArg='runs']=process.argv.slice(2);
if(!arg||!outArg)throw Error('Usage: report.mjs SCORE_AND_QA_PARENT NEW_REPORT [RAW_PARENT]');
const base=resolve(arg),out=resolve(outArg),raw=resolve(rawArg);await mkdir(out);
const shards=['h1','h2','h3','r11-a','r11-b','new-a','new-b'],sets=[],rows=[];
let refs;
for(const shard of shards){
 const results=await json(join(base,'score-'+shard,'results.json'));refs=results.refs;
 for(const s of results.sets){sets.push({shard,name:s.name,horizon:s.horizon,sha256:s.manifestSha256,windows:s.rows.length});
  for(const row of s.rows){for(const name of ['r4','r11','cold','shared']){
    const method=row[name];if(method?.status!=='produced')continue;
    const folder=join(base,'score-'+shard,s.name+'-'+s.horizon,row.id,name);
    const folders=await readdir(folder,{withFileTypes:true}),dir=folders.find(v=>v.isDirectory()&&v.name.startsWith('candidates-'));
    const record=JSON.parse(gunzipSync(await readFile(join(folder,dir.name,'candidates.json.gz'))));
    const counts=record.groups.map(g=>g.instances.length);
    method.measuredSelection={groups:counts.length,instances:counts.reduce((a,b)=>a+b,0),maxPerGroup:Math.max(0,...counts)};
    assert.equal(method.measuredSelection.instances,method.selected.length);
   }
   if(row.shared?.status==='produced'){
    const invocation=join(base,'score-'+shard,s.name+'-'+s.horizon,row.id,'shared');
    const folders=await readdir(invocation,{withFileTypes:true});
    const directory=folders.find(v=>v.isDirectory()&&v.name.startsWith('candidates-'));assert.ok(directory);
    const control=JSON.parse(gunzipSync(await readFile(join(invocation,directory.name,'r11-control.json.gz'))));
    const edges=control.completeness.examinedEdges;assert.equal(edges,row.r11.resources.pathEdges);
    row.sharedTwoOutputWork={referenceOrdinaryEdges:edges,entrantOrdinaryEdges:row.shared.entry.work.literalEdges,paidPairIndexAndSearch:row.shared.entry.work.charged,
      totalGraphWork:edges+row.shared.entry.work.totalGraphWork,referenceWorker:control.resources,
      interpretation:'Both output traversals plus the shared paid verifier. Fixed candidate-method ledger and common R4 preprocessing remain separate.'};
   }
   const old=shard[0]==='h',rep=old?(/repeat/.test(s.name)?'b':'a'):s.name.at(-1);
   rows.push({...row,rep,set:s.name,kind:old?'history':shard.startsWith('r11')?'r11':'new',key:[s.name,s.horizon,row.id].join('/')});}
 }
}
const pick=(rep,k)=>rows.filter(r=>r.rep===rep&&(k==='all'||r.kind===k||k==='r11-main'&&r.kind==='r11'&&!r.set.includes('confirm')||
 k==='r11-confirm'&&r.set.includes('confirm')||k==='chart'&&r.kind==='new'&&r.id.startsWith('C')||k==='native'&&r.kind==='new'&&r.id.startsWith('T')));
const methods=['r4','r11','cold','shared'],summary={},changes={};
for(const rep of ['a','b']){
 summary[rep]={};changes[rep]={};
 for(const k of ['history','r11-main','r11-confirm','r11','chart','native','new','all']){
  const group=pick(rep,k);summary[rep][k]=Object.fromEntries(methods.map(m=>[m,summarize(group,m)]));
  changes[rep][k]={r11ToCold:comparison(group,'r11','cold'),r11ToShared:comparison(group,'r11','shared'),r4ToCold:comparison(group,'r4','cold')};
 }
 assert.equal(pick(rep,'history').length,116);assert.equal(pick(rep,'r11').length,19);assert.equal(pick(rep,'new').length,9);
 assert.equal(summary[rep].all.r4.planned,67);assert.equal(summary[rep].new.r4.planned,5);
}
const guards=await json(join(base,'guards-r12/results.json')),qa=await json(join(base,'qa-r12/results.json'));
const controls={
 singleHistoryExact:rows.filter(r=>r.kind==='history'&&r.exactSingle===true).length,historyPlanned:rows.filter(r=>r.kind==='history').length,
 priorR4RankAndSelectionReplayed:rows.filter(r=>r.kind!=='new'&&r.oldR4OrderAndSelection===true).length,priorWindows:rows.filter(r=>r.kind!=='new').length,
 pairedControlExact:rows.filter(r=>r.pairSha256&&r.ablationVerified===true).length,pairedPlanned:rows.filter(r=>r.pairSha256).length,
 strictRankingEqualsSingle:rows.filter(r=>r.pairSha256&&r.coldMatchesR4===true).length,defaultChecks:guards,
 budgetViolations:rows.flatMap(r=>r.cold?.entry?.work.withinColdLimit===false?[r.key]:[]),
 strictResourceViolations:rows.filter(r=>{
  const x=r.cold;if(!successful(x))return true;
  const sel=x.measuredSelection,p=plan.budgets;
  return sel.maxPerGroup>p.perGroup||sel.instances>p.objects||sel.groups>p.groups||
   Math.max(x.resources.r4Worker?.maxRssKiB??0,x.resources.pairedWorker?.maxRssKiB??0)>p.peakWorkerKiB||
   (x.paired?.work?.ms??0)>p.pairWallMs||(x.paired?.work?.heaps??0)>p.pairHeaps||(x.paired?.work?.bytes??0)>p.pairBytes;
 }).map(r=>r.key),
 maxMembershipSwaps:Math.max(...rows.map(r=>r.shared?.entry?.displaced.length??0))};
const gates={};
for(const rep of ['a','b']){
 const a=changes[rep].new.r11ToCold,reg=changes[rep].r11.r11ToCold,all=changes[rep].all.r11ToCold;
 const noReviewIncrease=!all.increasedReview.some(x=>!x.metric.startsWith('nonTarget'))&&!all.optionalIncreases.length;
 const pass={newColdTop3And10:a.newTop3.length>0&&a.newTop10.length>0,noLostExistingConservativeHit:!reg.lostTop3.length&&!reg.lostTop10.length,
  fixedReviewAndOptional:noReviewIncrease,exactNoPair:controls.singleHistoryExact===controls.historyPlanned&&guards.every(g=>g.ok),
  equalCardinalityAndCeilings:!all.inconsistentBudgets.length&&!controls.budgetViolations.length&&!controls.strictResourceViolations.length,
  sharedControlVerified:controls.pairedControlExact===controls.pairedPlanned,allPlannedOutputs:!all.omitted.length};
 gates[rep]={...pass,passed:Object.values(pass).every(Boolean)};
}
const timing={method:'One process at a time on this host. Four pairs per acquisition. The second acquisition reverses method order; the first reverses H1 as an additional alternation. CLI startup is included. Worker peak is the largest reported per-process RSS; the system process tree was not sampled.',rows:[],summary:{}};
for(const rep of ['a','b']){
 const t=await json(join(base,'score-timing-'+rep,'results.json'));
 for(const set of t.sets)for(const r of set.rows){
  const originals=rows.find(v=>v.set===set.name&&v.id===r.id);
  const data={rep,set:set.name,id:r.id,methods:{}};
  for(const k of methods){const m=r[k];data.methods[k]={status:m.status,ms:m.ms,peakKiB:Math.max(m.resources?.r4Worker?.maxRssKiB??0,m.resources?.pairedWorker?.maxRssKiB??0),
   pairedMs:m.paired?.work?.ms??null,combinedGraphWork:m.entry?.work.totalGraphWork??null,exact:originals[k]?.rankingHash===m.rankingHash&&originals[k]?.selectionHash===m.selectionHash};}
  timing.rows.push(data);
 }
}
for(const k of methods)timing.summary[k]={wallMs:distribution(timing.rows.map(r=>r.methods[k].ms)),peakKiB:distribution(timing.rows.map(r=>r.methods[k].peakKiB))};
const publicAudit={};
for(const rep of ['a','b']){
 const grouped=[];
 for(const item of plan.frozenNew){
  const c=pick(rep,'new').find(r=>r.id===item.id);if(!c?.capture)continue;
  const arms={};
  for(const arm of ['usual','reference']){
   const dir=join(raw,'r12-'+rep,item.id,arm),p=await json(join(dir,'protocol.json')),series=await json(join(dir,'series.json'));
   const at=(keys,entries)=>Object.fromEntries(keys.map((key,i)=>[key,(entries?.[i]?.entries??[]).map(e=>e.type)]));
   arms[arm]={readyRegistrations:at(p.scopeKeys,p.ready.before),followupRegistrations:at(p.scopeKeys,series.listenerInventory.checkpoints.at(-1).after),
    registry:arm==='usual'?c.capture.usualRegistry:c.capture.referenceRegistry,publicBehavior:arm==='usual'?c.capture.usualBehavior:c.capture.referenceBehavior};
  }
  grouped.push({id:item.id,positive:item.positive,expectedOrdinary:item.ordinary,expectedReference:item.reference,actualOrdinary:c.capture.usualPresence,
   actualReference:c.capture.referencePresence,arms});
 }
 publicAudit[rep]=grouped;
}
const costs={};
for(const rep of ['a','b']){
 const fresh=pick(rep,'new'),p=fresh.map(r=>r.capture).filter(Boolean);
 costs[rep]={pairs:fresh.length,processes:2*p.length,heapFiles:12*p.length,rawBytes:p.reduce((n,c)=>n+c.usualBytes+c.referenceBytes,0),
  acquisitionMs:p.reduce((n,c)=>n+c.usualMs+c.referenceMs,0),pairBytes:distribution(p.map(c=>c.usualBytes+c.referenceBytes)),
  pairCaptureMs:distribution(p.map(c=>c.usualMs+c.referenceMs))};
}
const perCase=rows.map(r=>{
 const methodsForRow=Object.fromEntries((r.kind==='history'?['r4','r11','cold']:methods).map(k=>{
  const v=value(r,k);if(!successful(v))return [k,{status:v?.status??'unavailable',error:v?.error}];
  const en=v.entry;
  return [k,{status:v.status,exit:v.exit,reportStatus:v.reportStatus,anomaly:v.anomaly,ms:v.ms,peakWorker:v.resources,selectionHash:v.selectionHash,rankingHash:v.rankingHash,
   evidenceHash:v.evidenceHash,markdownHash:v.markdownHash,order:v.order,selectedCount:v.selected.length,measuredSelection:v.measuredSelection,scope:v.counts,metrics:v.metrics,
   firstCorrectRank:v.targets.filter(t=>t.positive&&t.rank).reduce((n,t)=>Math.min(n??Infinity,t.rank),null),
   targets:v.targets.map(t=>({...t,stage:targetStage(r,k,t)})),optional:v.optional,paired:v.paired,
   ...(en?{entry:{mode:en.mode,status:en.status,reason:en.reason,receiver:en.receiver,added:en.added,displaced:en.displaced,
    oldCount:en.oldCount,newCount:en.newCount,oldFamilies:en.oldFamilies,newFamilies:en.newFamilies,originallySelected:en.originallySelected,
    work:en.work,ordinaryPreprocessing:v.ordinaryPreprocessing}}:{})}];
 }));
 return {key:r.key,kind:r.kind,capture:r.rep,id:r.id,form:r.form,mode:r.mode,positive:r.positive,captureStatus:r.captureStatus,
   inputHashes:{series:r.seriesSha256,pair:r.pairSha256},sides:r.capture??null,methods:methodsForRow,
   sharedTwoOutputWork:r.sharedTwoOutputWork??null,control:{oldR4:r.oldR4OrderAndSelection,exactSingle:r.exactSingle,strictFallback:r.coldMatchesR4,sharedMatchesStockR11:r.ablationVerified,
    displacedOld:r.displaced,added:r.added},failure:r.failure??null};
});
const compact={};
const tests=join(base,'qa-r12','r12','runs','unit-entry');
for(const name of await readdir(tests)){
 const sample=name.startsWith('compact-')?'positive':'sameScope';
 for(const dir of await readdir(join(tests,name,'out'))){
  const r=await json(join(tests,name,'out',dir,'candidates.json'));
  const key=r.pairedEntry?'cold':'r11',target=r.retentionRanking.ranked.find(v=>v.nodeId===99);
  (compact[sample]??={})[key]={rank:target?.rank??null,selected:r.selectedInstanceCount,groups:r.groups.length,anomaly:r.retentionRanking.anomalyAssessment.status,
   reason:r.pairedWorkflow?.decisions.find(v=>v.usualReceiver===99)?.reason,added:r.pairedEntry?.added,displaced:r.pairedEntry?.displaced,
   charged:r.pairedEntry?.work.totalGraphWork,verifiedHeaps:r.pairedEntry?.work.verifiedHeaps};
 }
}
const result={schema:1,refs,compactFormatOnly:compact,planCommit:'b4623023b18a6177ebc521a8a1b175480584d3f0',manifestsCommit:'915527662d2b8eb3035dea6737bb1c6bd10fe3fe',
 decision:Object.values(gates).every(g=>g.passed)?'experimental-cold-gate-passed-default-still-r4':'keep-default-r4',
 commands:{single:'node <frozen>/src/cli.mjs candidates --rank-retention --series <usual-series> --output <new-dir>',r11:'--paired-workflow <pair>',r12Cold:'--paired-entry <pair>',r12Shared:'--entry-ablation <pair>',replay:'node examples/paired-entry/replay.mjs runs/recheck'},planSha256:digest(await readFile(new URL('plan.json',import.meta.url))),version:{node:process.version,chromium:rows.find(r=>r.kind==='new'&&r.capture)?.capture.profile??null},
 scope:'R3–R10 historical single-series replay. R11 development regressions include its former held-out and confirmation sets. The two new capture halves are independent. A and B repeat the same planned cases, not independent new applications.',
 costInterpretation:'Ordinary R4 flat-snapshot decoding, census and required integrity work have their own physical byte/node/edge counters. Cold path limit charges all additional paired indexing, registration and suffix probes, a conservative lookup/materialization allowance, and the selected ordinary traversal. sharedTwoOutputWork additionally includes the physically executed R11 control traversal in the ablation command. An unaffordable new reference-ready heap rejects on header before parsing. Shared control pays and reports all verifier work; it cannot satisfy the cold gate. Stock reverse-index extra rows are an estimate based on loop bounds and are not added to the optimized measured ledger. Shared assembly emits both R11 and entrant results, including both ordinary analyses; separate command times include both.',
 workload:'Both arms remain in their local isolate, hashes address exact bytes. File byte sizes and summed acquisition time exclude independent public smoke, timing, serialization of summaries and compression. New raw captures use transparent NTFS compression. Main CLI measurements ran in parallel shards. Timings are also available for eight serial same-byte pairs. Worker RSS excludes outside concurrent processes, browser acquisition and OS-wide memory.',
 scoring:'Every planned positive participates. An unranked, invalid or unproduced target has reciprocal rank zero. A tied target uses the last rank in its tie for conservative Hit and MRR. Review counts include all visible non-targets in the fixed Top K. Optional views disclose transitions, receiver rows and distinct non-target receiver IDs per case. An unavailable view is recorded separately and earns no review-load improvement.',
 chart:'Unmodified public Chart.js 4.5.1; tests an application lifecycle that omits destroy. Same-process registry identifier and actual canvas identity verify the oracle only. No cross-process node IDs or registry keys enter matching. CDP registration collections and path suffixes are limited to the declared scopes and frozen R11 shapes.',
 sets,controls,summary,changes,gates,costs,timing,publicAudit,qa,cases:perCase};
await save(join(out,'results.json'),result);
const {render}=await import('./render.mjs');await writeFile(join(out,'comparison.md'),render(result).trimEnd()+'\n',{flag:'wx'});
console.log(JSON.stringify({controls:{single:controls.singleHistoryExact,pairs:controls.pairedControlExact},gates,costs,timing:timing.summary},null,2));
