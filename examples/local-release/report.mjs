import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {home,json,save,refs,digest,plan} from './eval-tools.mjs';
import {aggregate,diff,distribution,acquisition} from './metrics.mjs';
const [baseArg,outArg,rawArg='runs/r13-local']=process.argv.slice(2),base=resolve(baseArg),out=resolve(outArg),raw=resolve(rawArg);
await mkdir(out);const methods=['r4','r11','strict12','diagnostic12','local13'],oldKeys={r4:'r4',r11:'r11',strict12:'cold',diagnostic12:'shared'};
const quality={},deltas={},cost={},timing=[],cases=[],original=[],gates={},inputManifests={};
const guards=await json(join(base,'guards/results.json')),defaults=await json(join(base,'defaults/results.json')),qa=await json(join(base,'qa/results.json'));
const interference=await json(join(home,'interference.json')),calibration=await json(join(home,'calibration.json'));
for(const rep of ['a','b']){
 const fresh=await json(join(base,'score-'+rep,'results.json')),hist=[];
 for(const part of ['early','late']){const h=await json(join(base,'history-'+rep+'-'+part,'results.json'));hist.push(...h.rows);}
 assert.equal(fresh.rows.length,12);assert.equal(hist.length,144);assert.equal(new Set(hist.map(x=>x.key)).size,hist.length);
 inputManifests[rep]=fresh.manifestSha256;const groups={history:hist,fresh:fresh.rows,known:fresh.rows.filter(x=>x.set==='known'),independent:fresh.rows.filter(x=>x.set!=='known'),
  form:fresh.rows.filter(x=>x.id[0]==='F'),media:fresh.rows.filter(x=>x.id[0]==='M'),all:[...hist,...fresh.rows]};
 const take=(row,k)=>row.key?(k==='local13'?row.actual:row.priorFull[k==='local13'?'r4':oldKeys[k]]):row.methods[k];
 quality[rep]={};deltas[rep]={};
 for(const [group,rows] of Object.entries(groups)){
  quality[rep][group]=Object.fromEntries(methods.map(k=>[k,aggregate(rows,r=>take(r,k))]));
  deltas[rep][group]=Object.fromEntries(methods.filter(m=>m!=='local13').map(k=>[k,diff(rows,r=>take(r,k),r=>take(r,'local13'))]));
 }
 const same=hist.filter(r=>r.exact&&r.status==='produced').length;
 const f=fresh.rows,a=deltas[rep].fresh.strict12,ind=deltas[rep].independent.strict12,ambient=quality[rep].fresh.local13;
 const recovered=f.find(x=>x.id==='S3')?.methods.local13.targets.find(t=>t.positive)?.tie?.[1]===1;
 const newBoth=ind.gains3.length>0&&ind.gains10.length>0;
 const reg=deltas[rep].known.r11,strict=f.every(r=>r.budget?.within&&r.budget.objects<=64&&r.budget.groups<=16&&r.budget.maxPerGroup<=8&&r.budget.objects===r.methods.r4.selected.length);
 const guardRows=guards.rows.filter(r=>r.rep===rep);
 gates[rep]={restoredFreshS3:recovered,newConservativeHit3And10:newBoth,noLostComparableKnownFullR11:reg.lost3.length===0&&reg.lost10.length===0,
  historicalSingleExact:same===144,allPublishedHistoricalWindows:hist.length,sameByteSingleMatches:same,oldConditionalHitsUnavailableWithoutReceipt:deltas[rep].history.r11.lost3,
  noTopReviewIncrease:a.increasedTopReview.length===0,noExpandedReviewIncrease:a.increasedExpanded.length===0,expandedDelta:a.increasedExpanded,
  nativeComparableFullReferenceOnNew:f.filter(r=>r.set!=='known'&&r.methods.r11?.inputKind==='archived-full-reference-control').length,
  strictBudgetAndCardinality:strict,allScores:ambient.produced===12,guardsValid:guardRows.every(r=>r.sameRanking&&r.reason===r.expected&&r.within),defaults:defaults.every(d=>d.identical)};
 const g=gates[rep];g.passed=g.restoredFreshS3&&g.newConservativeHit3And10&&g.noLostComparableKnownFullR11&&g.historicalSingleExact&&g.noTopReviewIncrease&&g.noExpandedReviewIncrease&&g.strictBudgetAndCardinality&&g.allScores&&g.guardsValid&&g.defaults;
 cost[rep]={reference:acquisition(f,'reference'),usual:acquisition(f,'usual'),graphUnits:distribution(f.map(r=>r.budget?.graphWork)),extra:distribution(f.map(r=>r.budget?.additional)),
  literal:distribution(f.map(r=>r.budget?.literal)),indexProbes:distribution(f.map(r=>r.methods.local13.entry?.work.indexProbes)),slotEdges:distribution(f.map(r=>r.methods.local13.entry?.work.slotEdges)),
  expandedReferencePages:f.reduce((n,r)=>n+(r.expandedReference?.ownerPages??0),0),expandedRawRows:f.reduce((n,r)=>n+(r.expandedReference?.rawListenerRows??0),0)};
 for(const r of f){
  for(const a of ['usual','reference']){const d=join(raw,'r13-'+rep,r.id,a),protocol=await json(join(d,'protocol.json')),local=await json(join(d,'local.json'));
   r.capture[a].stages=local.stages.map(s=>({phase:s.phase,cycle:s.cycle,digest:s.digest,ordinaryHeapSha:s.usualHeapSha256,owners:s.before.map(o=>({scope:o.scope,complete:o.complete,count:o.count}))}));
   r.capture[a].binding={run:local.run,epoch:local.binding.epoch,target:local.binding.target,isolate:local.binding.isolate,build:local.build,route:local.route};
   r.capture[a].publicEvidence={pre:protocol.pre,beforeClose:protocol.beforeClose,post:protocol.post,completedAction:protocol.action};
  }
 }
 for(const row of f.filter(r=>['F4','F5'].includes(r.id))){
  const witness=row.methods.local13.paired?.transitions?.find(t=>t.usualReceiver===row.oracle.ids[0]);
  row.callbackIdentityAudit=witness?{readyHandler:witness.usualHandler,settledHandlers:witness.usualStageEdges.map(p=>p.paths.map(q=>q.handler)),
   sampledOnce:witness.once,refLocalMembershipCounts:witness.referenceCounts,ordinaryAppBindCount:row.oracle.usualBehavior?.binds?.[0],
   referenceAppBindCount:row.oracle.referenceBehavior?.binds?.[0],continuity:witness.registrationContinuity,
   interpretation:'Local ordinary heap IDs verify the observed function object. The reference reports membership only. Same-site rebind at the reference is not resolved to a function identity.'}:null;
 }
 cases.push(...f);original.push(...hist.map(r=>({key:r.key,rep:r.rep,positive:r.positive,status:r.status,exact:r.exact,metrics:r.actual?.metrics,targets:r.actual?.targets,
  cli:r.actual?{exit:r.actual.exit,ms:r.actual.ms,peakKiB:r.actual.maxRssKiB,selection:r.actual.selectionHash,ranking:r.actual.rankingHash,evidence:r.actual.evidenceHash,markdown:r.actual.markdownHash}:null,
  published:Object.fromEntries(Object.entries(r.priorFull).map(([k,m])=>[k,{metrics:m.metrics,targets:m.targets.map(t=>({id:t.id,selected:t.selected,rank:t.rank,tie:t.tie,positive:t.positive})),rankingHash:m.rankingHash}]))})));
 const serial=await json(join(base,'timing-'+rep,'results.json'));
 for(const r of serial.rows){
  const scored=f.find(x=>x.id===r.id),ms={};
  for(const m of methods){const v=r.methods[m];ms[m]={ms:v.ms,peakKiB:Math.max(v.resources?.r4Worker?.maxRssKiB??0,v.resources?.pairedWorker?.maxRssKiB??0),inputKind:v.inputKind,
   totalGraphWork:v.entry?.work?.totalGraphWork??null,exact:v.rankingHash===scored.methods[m].rankingHash&&v.selectionHash===scored.methods[m].selectionHash};}
  timing.push({rep,id:r.id,methods:ms});
 }
}
const timingSummary=Object.fromEntries(methods.map(m=>[m,{wallMs:distribution(timing.map(r=>r.methods[m].ms)),workerPeakKiB:distribution(timing.map(r=>r.methods[m].peakKiB))}]));
const report={schemaVersion:1,refs,prereg:'cf89eeb7e5764df0c3d476e476465ce55d3921a7',probeReceipt:'7d0ea6104426e3b10c326f65bc4de58ca447d7a3',frozenEngine:refs.r13,inputCommit:'6122873028af24cadca2d664d75f57ed3436cdbe',
 inputManifests,decision:Object.values(gates).every(g=>g.passed)?'conditional-gate-passed-default-r4':'retain-r4',quality,deltas,gates,cost,timing,timingSummary,qa,defaults,
 interference:{cases:interference.cases.map(r=>({id:r.id,status:r.status,arms:r.interference})),protocol:'Both switches run public actions, ordinary heap pipeline on each usual arm and zero heaps on each reference; independent test-only WeakRef tickets checked after separate task and GC. No reference whole-heap identity. No listener function wrappers.'},calibration,guards:guards.rows,original,cases,
 definitions:{units:'Actual CDP request/result UTF-8 JSON payload bytes before normalization. Browser websocket framing, driver-level Playwright navigation traffic and OS IPC are excluded. Script events have their own byte counter. Full ordinary HeapProfiler calls, including six warm ID-assignment snapshots and six persisted snapshots, are itemized. The reference uses no HeapProfiler, whole-heap tracking, queryObjects or existing reference heap index.',
 scope:'At primary ready the same unique source/scope/event/options motif was observed. Only the usual arm has callback identity and strong suffixes checked at all four settled heap points. No reference receiver mapping, uninterrupted registration claim, whole-heap absence or leak verdict is inferred. A digest verifies content against the declared receipt; a caller who fabricates every matching input remains trusted.',
 cost:'Ordinary candidates retain the required existing cold census index only during the per-heap callback. Actual binary source directory probes, strong slot reads and literal traversal are charged. Candidate-family materialization uses a conservative allowance. Descriptor comparisons are charged in protocol rows; JS primitive instructions, full OS I/O and native debugger internals are not individually counted. Reported CDP scalar preflight still enumerates listeners inside Chrome; no protocol maximum or atomic read guarantees a hard native-work bound for an arbitrary concurrently changing owner. Oversize/partial local scope is unknown. Counts do not imply actual renderer instruction counts.',
 comparison:'All four frozen CLIs read the same usual bytes in each new pair. R11 and both R12 modes additionally receive archival full reference bytes for same-source S3, T1 and C1 only. These are explicitly different historical reference processes, not a new full reference capture. Nine new cases per repeat lack a native full-reference comparator; real old CLIs emit unknown/incompatible and single-arm fallback. Their planned targets remain present. R13 gets only its own freshly collected thin descriptor. Historical original 288 windows use identical original bytes and have no thin receipt; all R13 single-arm results are actually rerun. Published full-reference values are preserved for distinct original cases.',
 review:'Displayed top K counts all unrelated objects; expanded views count path rows, including unassigned traces, separately from receiver decision rows. They may describe the same object and should not be summed as distinct objects. Raw reference inventories include every scope at before and after of every stage. Missing diagnostic views in a previous mode cannot earn a review-load reduction.',
 provenance:'Known R11/R12 cases are regression only. The media/form scenarios are ordinary local application lifecycle omissions, not upstream unknown leaks or a formal blind evaluation. Public Chart.js 4.5.1 source remains untouched.'}};
await save(join(out,'results.json'),report);const {markdown}=await import('./render.mjs');await writeFile(join(out,'comparison.md'),markdown(report).trimEnd()+'\n',{flag:'wx'});
console.log(JSON.stringify({decision:report.decision,gates,timingSummary},null,2));
