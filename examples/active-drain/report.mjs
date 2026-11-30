import assert from 'node:assert/strict';
import {mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {save,sha} from '../paired-lifecycle/collect.mjs';
import {json,hash} from './cli-score.mjs';

const [rawArg='runs',outArg='runs/published']=process.argv.slice(2),raw=resolve(rawArg),out=resolve(outArg);await mkdir(out,{recursive:true});
const rows=await json(join(raw,'scored/scores.json')),hist=await json(join(raw,'history/history.json')),suite=await json(join(raw,'suite/results.json')),guards=await json(join(raw,'guards/guards.json')),presentation=await json(join(raw,'presentation/checks.json'));
const lock=await json('examples/active-drain/inputs.json'),plan=await json('examples/active-drain/plan.json'),cuts=[1,3,10],methods=['r4','r14','guarded','active'];
const sum=a=>a.reduce((n,v)=>n+v,0),count=(s,f)=>s.filter(f).length;
function spread(values){
 const x=values.toSorted((a,b)=>a-b);return {n:x.length,min:x[0],p50:(x[Math.floor((x.length-1)/2)]+x[Math.floor(x.length/2)])/2,p95:x[Math.ceil(.95*x.length)-1],max:x.at(-1),total:sum(x)};
}
function aggregate(values){
 if(values.some(x=>x===null))return null;const n=sum(values.map(x=>x.n)),hits=cuts.map((_,i)=>sum(values.map(x=>x.hits[i]))),review=cuts.map((_,i)=>sum(values.map(x=>x.review[i])));
 return {n,hits,rates:hits.map(h=>n?h/n:null),mrr:n?sum(values.map(x=>x.rr))/n:null,nonTargetReview:review};
}
const compact=[],summary={},block=async p=>sha(await readFile(p));
for(const row of rows){
 const d=join(raw,row.rep,row.name),start=(await stat(join(d,'evaluation-only.json'))).birthtimeMs,stop=(await stat(join(d,'pair.json'))).mtimeMs;
 const clean={};
 for(const name of methods){
   const m=row.methods[name];assert.equal(m.status,'produced');
   const body=await json(m.file),proof=body.pairedWorkflow,entry=body.pairedEntry;
   clean[name]={cli:m.file,cliSha256:m.sha256,exit:m.code,ms:m.ms,peakKiB:m.peakKiB,groupCount:m.groupCount,objects:m.objectCount,perGroup:m.peakGroup,objectQueue:m.objects,
     selectionHash:m.selectionHash,rankingHash:m.rankingHash,focusSelected:m.focusSelected,peerSelected:m.peerSelected,objectMetrics:m.objectMetrics,actionQueue:m.action,actionMetrics:m.actionMetrics,
     localPathMarks:m.pathRows.filter(x=>x.outcome==='attributed').map(x=>x.receiver),review:m.expanded,rawTransitions:m.pathRows,rawDecisions:m.receiverRows,
     sinkVerified:m.sinkVerified,leadStatus:m.attributed,reason:m.reason,entryReason:entry?.reason??null,donorSizes:body.groups.map(g=>g.instances.length),anomaly:m.anomalyAssessment,
     work:m.work,ordinaryHeapIO:m.ordinaryPreprocessing,phaseVerification:m.certifiedDelivery};
 }
 compact.push({rep:row.rep,case:row.name,mechanism:row.family,control:row.kind,inputs:{pair:row.pair,series:row.series},truth:row.truth,localGradingIds:row.ids,
  independent:row.oracle,acquisition:{startMs:start,stopMs:stop,wallMs:stop-start,...row.capture},outputs:clean});
}
for(const rep of ['a','b']){
 const s=compact.filter(r=>r.rep===rep),domain={};
 for(const name of methods){
  const m=s.map(r=>r.outputs[name]),d={};
  for(const unit of ['object','action'])d[unit]=Object.fromEntries(['anomaly','qualified','physical'].map(k=>[k,aggregate(m.map(x=>x[unit+'Metrics']?.[k]??null))]));
  domain[name]={...d,coldMs:spread(m.map(x=>x.ms)),workerPeakKiB:spread(m.map(x=>x.peakKiB)),graphWork:spread(m.map(x=>x.work.totalGraphWork)),
   literalPaths:sum(m.map(x=>x.review.localLiteralPaths)),nonAnomalyLiteralPaths:sum(m.map(x=>x.review.normalLiteralPaths)),expanded:sum(m.map(x=>x.review.all)),required:sum(m.map(x=>x.review.required)),
   requiredNonQualified:sum(m.map(x=>x.review.requiredNonQualified)),requiredNonAnomaly:sum(m.map(x=>x.review.requiredNonAnomaly)),
   allAnomalyUnknown:count(m,x=>x.anomaly==='unknown'),qualifiedOutside:count(s,r=>r.truth.qualified&&!r.outputs[name].focusSelected),
   reportedNormalActionPaths:count(s,r=>!r.truth.anomaly&&r.outputs[name].actionQueue?.includes(r.localGradingIds.focus))};
 }
 const byArm={};for(const arm of ['usual','reference']){
  const caps=s.map(r=>r.acquisition[arm]);
  byArm[arm]={armMs:spread(caps.map(c=>c.ms)),actualActionMs:sum(caps.map(c=>c.actionMs)),stageMs:sum(caps.map(c=>c.snapshotMs)),heapBytes:sum(caps.map(c=>c.heapBytes)),savedHeaps:sum(caps.map(c=>c.savedHeaps)),
   physicalHeaps:sum(caps.map(c=>c.physicalHeaps)),localCalls:sum(caps.map(c=>c.localCalls)),localResponseRows:sum(caps.map(c=>c.localResponseRows)),localTrafficBytes:sum(caps.map(c=>c.localTrafficBytes)),
   heapCalls:sum(caps.map(c=>c.heapCalls)),heapTrafficBytes:sum(caps.map(c=>c.heapTrafficBytes)),readbackMs:sum(caps.map(c=>c.destination.wallMs)),
   fileCount:sum(caps.map(c=>c.destination.physicalFiles)),fileBytes:sum(caps.map(c=>c.destination.fileBytes)),instrumentedDestinationCalls:sum(caps.map(c=>c.destination.wire?.calls??0)),
   instrumentedDestinationBytes:sum(caps.map(c=>c.destination.wire?.bytes??0)),auditPages:sum(caps.map(c=>c.auditPages)),collectorPeakKiB:Math.max(...caps.map(c=>c.collectorPeakKiB)),maxBrowserProcessPeakKiB:Math.max(...caps.map(c=>c.browserPeakIndividualKiB))};
 }
 const rawPath=r=>r.outputs.r14.localPathMarks.includes(r.localGradingIds.focus);
 summary[rep]={pairs:s.length,methods:domain,qualified:count(s,r=>r.truth.qualified),physical:count(s,r=>r.truth.physical),anomaly:count(s,r=>r.truth.anomaly),
  stages:{physical:count(s,r=>r.truth.physical),qualifiedByOracle:count(s,r=>r.truth.qualified),destinationAndSiblingCertified:count(s,r=>r.outputs.active.sinkVerified),
   priorLocalPathMarked:count(s,rawPath),priorLocalMarkWithoutConsumptionOrStableSibling:count(s,r=>rawPath(r)&&!r.outputs.active.sinkVerified),
   originalPathAndDestinationAgree:count(s,r=>rawPath(r)&&r.outputs.active.sinkVerified),matchingNormalExport:count(s,r=>rawPath(r)&&r.outputs.active.sinkVerified&&!r.truth.anomaly),
   selectedQualifiedTargets:count(s,r=>r.truth.qualified&&r.outputs.active.focusSelected),endToEndLeads:sum(s.map(r=>r.outputs.active.actionQueue.length)),
   unknownPairs:count(s,r=>r.outputs.active.leadStatus==='unknown'),sameRankingAndSelectionAsR4:count(s,r=>r.outputs.active.rankingHash===r.outputs.r4.rankingHash&&r.outputs.active.selectionHash===r.outputs.r4.selectionHash)},
  cost:{wallMs:Math.max(...s.map(r=>r.acquisition.stopMs))-Math.min(...s.map(r=>r.acquisition.startMs)),pairWallMs:spread(s.map(r=>r.acquisition.wallMs)),arms:byArm}};
}
const history={r18:hist.windows.map(x=>({rep:x.rep,id:x.id,input:x.input,targets:x.targets,n:x.count,hits:x.hits,sameRanking:x.sameRanking,sameSelection:x.sameSelection,cli:x.now.file})),
 r14:hist.pairs.map(x=>({rep:x.rep,id:x.id,targets:x.ids,positive:x.positive,oldRanks:x.archived.map(t=>t.tie),r4Order:x.run.ordinary.order,r14Order:x.run.r14.order,r19Order:x.run.active.order,reason:x.run.active.activeReason,
   exactR14:x.exactR14,exactR4:x.unchangedR4,activeFallback:x.activeFallsBack,cli:Object.fromEntries(Object.entries(x.run).map(([k,v])=>[k,v.file]))})),defaults:hist.defaults};
const report={schema:'memory-lab-active-delivery/1',round:19,plan:lock.plan,preregistration:'f6f16e7',implementation:lock.engine,frozenBytes:'b72d5d4',presentationCommit:'dc6bd24',
 engines:{r4:plan.baseline,r14:plan.r14,guarded:'existing R14 evidence rule + R15 safety at '+lock.engine,active:lock.engine},
 profile:(await json(join(raw,'a/download-omission/usual/capture.json'))).profile,node:process.version,inputs:{files:lock.files,pairs:lock.rows.length,manifestSHA256:await block('examples/active-drain/inputs.json')},
 criteria:{caps:[16,64,8,200000],cutoffs:cuts,units:'Separate independently graded abnormal-object, qualified action receiver and physically changed scoped-membership targets. Miss=0; conservative end of tie. Path audits have no object order. R4 provides no separate attribution output.',runKinds:'Two independent new captures of both previously unscored local workflows. Archived replays have their original bytes. No customer site or upstream defect is asserted.'},
 adopted:false,diagnosticGate:false,summary,cases:compact,history,guardChecks:guards,presentation,tests:{focused:suite.focused,full:suite.full},
 decision:'Keep R4. A public destination distinguishes six unusable membership changes per repeat. Valid normal exports and terminal omissions share the same evidence. The four fully matched targets per repeat were outside the frozen object list. All review rows remain. No attributed shortlist or ranking benefit.',
 humanCost:{operatorInteractions:0,authoringAndReviewMinutes:null,reason:'Automated replay needs two preconfigured destination observers, a public single-scope action, an independent same-class peer, known input bytes and a reviewed controlled build. No person-time log was collected during implementation. The measured acquisition clocks include browser startup and observer calls. Validated local CDP counters and the distinct external destination counters are itemized. Internal Playwright protocol traffic outside those counters was not instrumented.'},
 correctnessOnly:{branch:'fix/isolated-bounded-edge-scheduler',commit:'54903ea306b22281ab324df7e30cf64b08c56142',source:'b318fbf1c60bfc7c6d38e1c48ec91839fcc96eaa',priorVerifiedDedicatedTests:[8,8],includedInRanker:false,repeatedStress:false}};
await save(join(out,'results.json'),report);
const lines=['# R19 paired comparisons','','All 36 cases use the pinned bytes. The object queue for R4, archived R14 and R19 is empty in every case. The attributed receiver queues of archived R14 and R19 are also empty. For each positive denominator in a row, Hit@1, Hit@3, Hit@10 and reciprocal rank are all zero. A zero denominator has no rate. R4 has no action-attribution queue. Raw local paths have no object rank. The JSON includes all three per-target domains, non-target review counts at every cutoff, original rows, reason codes and exact CLI paths.','','| Rep | Workflow / control | Physical / qualified / abnormal targets | R14 raw marked focus | R19 checked consumption and sibling | R19 receiver verdict | All / required expanded items | R4 literal paths | R19 cold ms | Pair acquisition s |','|---|---|---:|---:|---:|---|---:|---:|---:|---:|'];
for(const r of compact){const n=r.outputs.active;lines.push('| '+[r.rep,r.case,[r.truth.physical,r.truth.qualified,r.truth.anomaly].join(' / '),Number(r.outputs.r14.localPathMarks.includes(r.localGradingIds.focus)),Number(n.sinkVerified),n.reason,
 n.review.all+' / '+n.review.required,r.outputs.r4.review.localLiteralPaths,Math.round(n.ms),(r.acquisition.wallMs/1000).toFixed(2)].join(' | ')+' |');}
await writeFile(join(out,'case-results.md'),lines.join('\n')+'\n',{flag:'wx'});
console.log(JSON.stringify(Object.fromEntries(['a','b'].map(k=>[k,summary[k].stages]))));
