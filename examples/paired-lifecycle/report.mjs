import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const [scoreRoot,dest]=process.argv.slice(2);
if(!scoreRoot||!dest)throw Error('Usage: report.mjs SCORE_PARENT NEW_OUTPUT [CAPTURE_PARENT]');
await mkdir(dest);
const json=async p=>JSON.parse(await readFile(p,'utf8')),load=name=>json(join(scoreRoot,name,'results.json'));
const plan=await json(new URL('plan.json',import.meta.url)),sets=[];let refs;
for(const part of ['h3','h4','h5','h6','h7','h8','prefix','full','h10','dev','held']){
 const r=await load('eval-'+part);if(refs)assert.deepEqual(refs,r.refs);refs=r.refs;sets.push(...r.sets);
}
const confirmationSets=(await load('eval-confirm')).sets;
const captureRoot=resolve(process.argv[4]??'runs/locked');
for(const set of [...sets,...confirmationSets].filter(s=>s.name.startsWith('r11-')))for(const row of set.rows){
 if(!row.capture)continue;
 const dir=join(captureRoot,set.name,row.id,'usual'),protocol=await json(join(dir,'protocol.json'));
 const usualReadyBytes=(await stat(join(dir,protocol.ready.path))).size;
 row.capture.additionalSavedBytes={usualReady:usualReadyBytes,completeReference:row.capture.reference.bytes,
  total:usualReadyBytes+row.capture.reference.bytes};
}
const selectionAudit=await load('coverage');
const qa=await load('qa'),audit=await load('audit'),guards=await load('identity-checks'),timing=await load('timing');
const scoped=sets.flatMap(s=>s.rows.map(r=>({...r,batch:s.name,horizon:s.horizon})));
const fresh=r=>r.batch.startsWith('r11-'),first=r=>!r.batch.endsWith('repeat')&&!r.batch.endsWith('-b');
const contrast=r=>r.r11??r.single;
function quant(values){
 const a=values.filter(Number.isFinite).sort((x,y)=>x-y),n=a.length;
 return n?{n,median:(a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2,p95:a[Math.ceil(.95*n)-1],max:a.at(-1)}:{n:0,median:null,p95:null,max:null};
}
const reasonCounts=values=>values.reduce((a,b)=>{a[b]=(a[b]??0)+1;return a;},{});
function summarize(rows){
 const out={caseWindows:rows.length,planned:rows.reduce((n,r)=>n+r.positive.filter(Boolean).length,0),normalCases:rows.filter(r=>r.positive.every(v=>!v)).length,
  mixedCases:rows.filter(r=>r.positive.some(Boolean)&&r.positive.some(v=>!v)).length,missing:rows.filter(r=>r.status!=='paired').map(r=>[r.batch,r.id,r.status])};
 const paired=rows.filter(r=>r.status==='paired');
 for(const method of ['r4','r11']){
  const all=paired.map(r=>method==='r4'?r.r4:contrast(r)),metrics={};
  const fields=['hit3','hit10','worstHit3','worstHit10','worstReciprocal','positive','selectedPositive','negative3','negative10','mixed3','mixed10','nonTarget3','nonTarget10','labelledNormal3','labelledNormal10','visible'];
  for(const k of fields)metrics[k]=all.reduce((n,s)=>n+s.metrics[k],0);
  out[method]={...metrics,conservativeMRR:out.planned?metrics.worstReciprocal/out.planned:null,
   selectedObjects:all.reduce((n,r)=>n+r.selected.length,0),produced:all.length,cliOutcomes:reasonCounts(all.map(r=>r.reportStatus+' / exit '+r.exit)),unknown:all.filter(r=>r.anomaly==='unknown').length,
   positiveStates:reasonCounts(all.flatMap(s=>s.targets.filter(t=>t.positive).map(t=>t.state))),
   wallMs:quant(all.map(r=>r.ms)),peakKiB:quant(all.map(r=>Math.max(r.resources.r4Worker?.maxRssKiB??0,r.resources.pairedWorker?.maxRssKiB??0)))};
 }
 const pairRows=paired.filter(r=>r.r11?.paired);
 if(pairRows.length){
  const optional={transitionRecords:0,objectDecisions:0,outsideSelection:0,pureNormalNonTargetPaths:0,mixedNonTargetPaths:0,pureNormalNonTargetDecisions:0,mixedNonTargetDecisions:0};
  for(const row of pairRows){
   const p=row.r11.paired,positive=new Set(row.r11.targets.filter(t=>t.positive).map(t=>t.id));
   optional.transitionRecords+=p.transitions.length;optional.objectDecisions+=p.decisions.length;
   optional.outsideSelection+=p.decisions.filter(d=>d.reason==='outside-r4-selection').length;
   const group=!positive.size?'pureNormal':row.positive.some(v=>!v)?'mixed':null;
   if(group){optional[group+'NonTargetPaths']+=p.transitions.filter(t=>!positive.has(t.usualReceiver)).length;
    optional[group+'NonTargetDecisions']+=p.decisions.filter(d=>!positive.has(d.usualReceiver)).length;}
  }
  out.additionalPairDiagnostics=optional;
 }
 out.references=reasonCounts(paired.map(r=>contrast(r).paired?.reason??contrast(r).paired?.status??'single-arm-only'));
 out.unchangedSingle=paired.filter(r=>r.sameSingleEvidence&&r.sameSingleMarkdown).length;
 out.sameSelection=paired.filter(r=>r.sameSelection).length;out.preservedRows=paired.filter(r=>r.preservedRows).length;
 out.newTargets=paired.flatMap(r=>r.r4.targets.flatMap((t,i)=>t.positive&&(!t.rank||t.rank>10)&&contrast(r).targets[i].tie?.[1]<=10?[{batch:r.batch,id:r.id,target:t.id,rank:contrast(r).targets[i].rank}]:[]));
 out.lostPreviousHits=paired.flatMap(r=>r.r4.targets.flatMap((t,i)=>{
  const n=contrast(r).targets[i];return t.positive&&[3,10].some(k=>(t.rank&&t.rank<=k&&!(n.rank&&n.rank<=k))||(t.tie&&t.tie[1]<=k&&!(n.tie&&n.tie[1]<=k)))?[{batch:r.batch,id:r.id,target:t.id}]:[];}));
 out.extraControlReviews=paired.filter(r=>r.positive.some(v=>!v)&&[3,10].some(k=>contrast(r).metrics['nonTarget'+k]>r.r4.metrics['nonTarget'+k]))
   .map(r=>({batch:r.batch,id:r.id,top3:r.delta.nonTarget3,top10:r.delta.nonTarget10}));
 return out;
}
const summary={},gates={},construction={};
for(const arm of ['a','b']){
 const all=scoped.filter(r=>first(r)===(arm==='a')),n=all.filter(fresh),h=all.filter(r=>!fresh(r)),held=n.filter(r=>r.split==='held-out');
 const grouped={history:h,r3to8:h.filter(r=>r.horizon==='original'&&!r.batch.startsWith('r10-')),r9prefix:h.filter(r=>r.horizon==='prefix'),r9full:h.filter(r=>r.horizon==='full'),
   r10:h.filter(r=>r.batch.startsWith('r10-')),fresh:n,development:n.filter(r=>r.split==='development'),held,
   publicLibraries:n.filter(r=>r.form!=='signal'),standardAPI:n.filter(r=>r.form==='signal'),overall:all};
 summary[arm]=Object.fromEntries(Object.entries(grouped).map(([k,v])=>[k,summarize(v)]));
 const s=summary[arm];
 gates[arm]={allProduced:!s.overall.missing.length,allOracles:n.every(r=>r.capture?.oracleCheck==='frozen'),singleArmExact:s.overall.unchangedSingle===all.length,
  unchangedCandidates:s.overall.sameSelection===all.length,preserveVisible:s.overall.preservedRows===all.length,holdoutRecovery:s.held.newTargets.length>0,
  retainsOldHits:!s.overall.lostPreviousHits.length,noAddedControlReviews:!s.overall.extraControlReviews.length,
  unknownEverywhere:s.overall.r11.unknown===all.length,resourceLimits:n.every(r=>r.r11?.resources.pairedWorker.maxRssKiB<=plan.budgets.peakRssMiB*1024&&r.r11.paired.work.ms<=plan.budgets.pairedTimeoutMs)};
 gates[arm].qualityGate=Object.values(gates[arm]).every(Boolean);
 construction[arm]={completePairs:n.filter(r=>r.capture).length,savedHeapsPerArm:6,discardedIdentityPrimersPerArm:6,
  extraUsualReadyBytes:n.reduce((v,r)=>v+(r.capture?.additionalSavedBytes.usualReady??0),0),extraReferenceBytes:n.reduce((v,r)=>v+(r.capture?.reference.bytes??0),0),extraReferenceMs:n.reduce((v,r)=>v+(r.capture?.reference.ms??0),0),
  usualBytes:n.reduce((v,r)=>v+(r.capture?.usual.bytes??0),0),usualMs:n.reduce((v,r)=>v+(r.capture?.usual.ms??0),0),
  matched:n.filter(r=>r.r11?.paired?.status==='compared').length,pairedHeapsRead:n.reduce((v,r)=>v+(r.r11?.paired.work.heaps??0),0)};
}
const costs={};for(const id of ['D1','H1','H7','S3']){
 costs[id]={};for(const k of ['r4','r11']){const s=timing.filter(v=>v.id===id&&v.method===k);
  costs[id][k]={ms:quant(s.map(x=>x.wallMs)),peakKiB:quant(s.map(x=>x.peakKiB)),extraMs:quant(s.map(x=>x.contrastMs))};}
}
const confirmation={sets:confirmationSets,preRegistration:'a26d85f',includedInPrimaryGate:false,byCapture:{}};
for(const set of confirmationSets){
 const rows=set.rows.map(r=>({...r,batch:set.name,horizon:set.horizon})),s=summarize(rows),bg=rows.find(r=>r.id==='S2');
 const p=bg.r11?.paired,focus=bg.r4.targets[0].id;
 confirmation.byCapture[set.name]={summary:s,scopeCounterexample:p?.decisions.find(d=>d.usualReceiver===focus)?.reason??null,
  forbiddenPromotion:p?.decisions.some(d=>d.usualReceiver===focus&&d.status==='scoped-path-contrast')??null};
}
const firstEngineComparison=[];
const priorRoot=process.argv[5];
if(priorRoot)for(const part of ['dev','held']){
 const earlier=await json(join(priorRoot,'eval-'+part,'results.json'));
 for(const set of earlier.sets){
  const later=sets.find(s=>s.name===set.name);
  for(const row of set.rows){const cur=later.rows.find(x=>x.id===row.id);
   firstEngineComparison.push({batch:set.name,id:row.id,earlier:row.r11?.order??null,final:cur.r11?.order??null,
    sameOrder:row.r11?.orderHash===cur.r11?.orderHash,earlierReason:row.r11?.paired?.reason??null,finalReason:cur.r11?.paired?.reason??null});
  }
 }
}
const result={refs,initialEngine:'4c5e2c5d8a888127ec7fa4c73fe973802a7373c1',capturedInputs:'3008042',supplement:'a26d85f',confirmation,firstEngineComparison,selectionAudit,preregistration:'6f7b6a7',workflowCommit:'172913c',method:'Public-action path contrast conditional on two independent process captures of one build and one workflow. IDs remain local. The same R4 candidate pool is used. An anomaly verdict or whole-object causal inference is outside this evidence.',
 costScope:'Incremental saved bytes include the original arm’s added mounted-state heap and the complete reference. Standalone usual-ready collection time was not recorded. A case arm includes browser startup, GC, six discarded identity primers, six saved heaps and reading the independent oracle. Batch comparisons can include other local workers. Separate serial latency uses both captures in opposite execution orders.',
 initialDevelopment:'The first developer collector attempts stopped before baseline because permanent toolbar DOM wrappers lacked snapshot IDs. The public toolbar retains its normal controls, never a diagnostic target. The frozen Choices.js 3.0.3 API spelling was verified and corrected before held-out capture. Both primary collections used the same frozen primary fixture. The separate confirmation used the frozen lexical listener application.',
 planCases:plan.cases,coveragePolicy:'All planned positive targets remain in the denominator including misses and invalid comparisons. A repeated acquisition tests reproducibility. R9 full and prefix share underlying workloads. An oracle disagreement is retained separately and fails the gate.',summary,gates,construction,costs,qa,guards,audit,timing,sets};
await writeFile(join(dest,'results.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});

const lines=[],pair=(a,b)=>a+' → '+b,fmt=n=>Number.isFinite(n)?n.toFixed(3):'–';
lines.push('# Paired public lifecycle workflows on Windows','',
 'The experiment contrasts one precisely scoped public removal with the ordinary close on an independent run of the same build and route. All analysis and heap files are local. The accepted single-arm engine is R4 '+refs.r4+'. The final opt-in implementation is '+refs.r11+'. The original method and review gates were frozen before the two held-out families were scored. An additional background-consumer abstention was specified during code inspection before reading those scores. The revised engine reran every original window on the locked bytes. A new lexical-listener cohort was first collected and scored after the final engine freeze.',
 '','## Decision','');
const gate=Object.values(gates).every(g=>g.qualityGate);
lines.push(gate?'The paired option passed the preregistered gate in both acquisitions. Its measured benefit is conditional on a complete reference workflow. R4 remains the single-arm default.':'The preregistered quality gate was missed. R4 remains the accepted default and the paired comparison is an isolated experiment.',
 '','Each row gives R4 → paired R11. Historical rows use the identical single-arm fallback. The published rank tiebreaker has no effect on conservative MRR or conservative Hit. A miss contributes zero.',
 '','| Acquisition and population | Planned positive targets | Hit@3 | Hit@10 | Conservative Hit @3 / @10 | Conservative MRR | Pure normal reviews @3 / @10 | Mixed non-target reviews @3 / @10 |',
 '|---|---:|---:|---:|---|---:|---|---|');
for(const [letter,s] of Object.entries(summary))for(const k of ['history','fresh','held','publicLibraries','standardAPI','overall']){
 const r=s[k],a=r.r4,b=r.r11;lines.push('| '+[letter+' '+k,r.planned,pair(a.hit3,b.hit3),pair(a.hit10,b.hit10),pair(a.worstHit3+'/'+a.worstHit10,b.worstHit3+'/'+b.worstHit10),
  pair(fmt(a.conservativeMRR),fmt(b.conservativeMRR)),pair(a.negative3+'/'+a.negative10,b.negative3+'/'+b.negative10),pair(a.mixed3+'/'+a.mixed10,b.mixed3+'/'+b.mixed10)].join(' | ')+' |');}
lines.push('','Each new collection covers 16 workloads in 32 fresh browser processes. The reference differs by one registered public action, except explicit mismatched and invalid controls. The two complete collections are repeats. R9 prefix and full reuse the same underlying historical workloads. Labelled positives that were never selected and invalid comparisons stay in their original denominators.',
 '','## Public workflows','',
 'OpenLayers 10.10.0 clears a map target in the ordinary arm. The reference first calls the public Map.removeInteraction API for the focused interaction. A separate pair uses 10.11.0 on both arms as a fixed negative. The fix or package version is never contrasted across arms to score a receiver. [Upstream issue](https://github.com/openlayers/openlayers/issues/17497) · [Maintainer-merged fix](https://github.com/openlayers/openlayers/pull/17640) · [Public map API](https://openlayers.org/en/latest/apidoc/module-ol_Map-Map.html)',
 '','The first held-out library workflow uses a Vue conditional select and the documented Choices.destroy call before ordinary removal. Real public selection produces the same displayed value in both arms before the action. The native held-out control compares panel close with AbortController.abort for a signal-owned browser registration. It is a controlled application workflow. [Vue cookbook reproduction](https://v2.vuejs.org/v2/cookbook/avoiding-memory-leaks.html) · [DOM Standard](https://dom.spec.whatwg.org/#dom-abortcontroller-abort)',
 '','The caller supplies the public action contract and the bracketed observations. Both arms use the same R4 library data and complete DOMDebugger inventories. The candidate adds a mounted checkpoint, an independent reference process, and the public attachment/status observations. The controller hashes actual script bytes and locates original callbacks by source digest, line and column. The existing engine validates the narrow bound/lexical receiver suffix inside each local heap. Only structural motifs cross the process boundary. Repeated source sites, opaque suffixes, a second same-scope consumer and incomplete or wrong UI actions stay unresolved.',
 '','## Per-case work and scores','',
 'P means a preregistered positive object. N includes intentionally live normal consumers. Rank parentheses give the worst rank in an evidence tie. Review means all entries visible outside the fixed positive labels. Repeated captures and each cost are separate.',
 '','| Batch | Case, mode | Labels | R4 → R11 ranks | Non-target @3 / @10 | Paired status | Usual / reference capture s | Extra saved MiB, ready + reference | CLI ms R4 / paired |',
 '|---|---|---|---|---|---|---:|---:|---:|');
const rank=t=>t.rank?(t.rank+(t.tie&&t.tie[0]!==t.tie[1]?' ('+t.tie[1]+')':'')):t.state;
const ranks=r=>r.targets.map(rank).join(', ');
for(const r of scoped.filter(fresh)){
 if(r.status!=='paired'){lines.push('| '+r.batch+' | '+r.id+' | '+r.positive+' | '+r.status+' | | | | | |');continue;}
 const p=r.r11.paired,c=r.capture,a=r.r4.metrics,b=r.r11.metrics;
 const why=p.reason??p.decisions.filter(d=>d.status==='unknown').map(d=>d.reason).filter((v,i,all)=>all.indexOf(v)===i).join(', ');
 lines.push('| '+[r.batch,r.id+' '+r.mode,r.positive.map(b=>b?'P':'N').join(', '),pair(ranks(r.r4),ranks(r.r11)),
   pair(a.nonTarget3+'/'+a.nonTarget10,b.nonTarget3+'/'+b.nonTarget10),p.status+(why?' / '+why:''),fmt(c.usual.ms/1000)+' / '+fmt(c.reference.ms/1000),
   (c.additionalSavedBytes.usualReady/2**20).toFixed(1)+' + '+(c.reference.bytes/2**20).toFixed(1),r.r4.ms+' / '+r.r11.ms].join(' | ')+' |');
}
lines.push('','The independent attachment button reads a public API result or rendered component state before the common close. A pending release and an unrelated button are invalid comparisons. The same role, action sequence, ordinary UI values, build digest, browser profile and document route must match. The first visible consumer is checked after settling and followup. The paired label getter releases transient handles before closing and is read only by the evaluation harness.',
 '','| Batch | Case | Same build / route / pre-UI | Value before (usual / reference) | Active attachment before common close (usual / reference) | Public action | Post main / secondary counts, usual / reference | Label present at followup, usual / reference |',
 '|---|---|---|---|---|---|---|---|');
for(const r of scoped.filter(fresh).filter(r=>r.capture)){
 const c=r.capture,a=c.usualPost.at(-1),b=c.referencePost.at(-1);
 lines.push('| '+[r.batch,r.id,[c.sameBuild,c.sameRoute,c.sameReadyUI].join('/'),c.usualPre.value+' / '+c.referencePre.value,c.usualBeforeClose+' / '+c.referenceBeforeClose,
 c.action.selector+' '+(c.action.completion||'no completion'),a.main+'/'+a.side+' / '+b.main+'/'+b.side,c.usual.presence+' / '+c.reference.presence].join(' | ')+' |');}
lines.push('','## Stage and holder evidence','',
 'Every original handler/receiver ID is scoped to its own epoch. For every mapped original the machine file gives ready, back 1–3 and followup, both original handler IDs and typed slot chains, each public event scope and source site. The independent flat-heap audit checks whether the original registration remains on the same owner, whether the original suffix still exists, and whether the receiver remains anywhere in that arm’s heap. A disappeared registration can coexist with a surviving receiver.',
 '','| First collection | Original scoped event | Usual path(s) | Reference path(s) | Other witnessed holders | Object decision |','|---|---|---|---|---|---|');
for(const r of scoped.filter(x=>fresh(x)&&first(x)&&x.r11)){
 const p=r.r11.paired;
 if(p.status!=='compared'){lines.push('| '+r.id+' | — | — | — | — | '+p.reason+' |');continue;}
 const t=p.transitions,counts=(items,k)=>[...new Set(items.filter(x=>x[k]).map(x=>x[k].at(-1)))].join(', ')||'unmapped';
 const focus=t.filter(t=>t.scope==='document'),other=t.filter(t=>t.scope!=='document').map(t=>t.scope+' '+t.event+' '+t.status);
 lines.push('| '+[r.id,[...new Set(focus.map(x=>x.event))].join(', ')||'none',counts(focus,'usual'),counts(focus,'reference'),other.join(', ')||'none witnessed',
   [...new Set(p.decisions.map(d=>d.reason??d.status))].join(', ')||'no supported receiver'].join(' | ')+' |');}
lines.push('','A single remaining response or a collected object does not prove causality. D4/H4 explicitly save the same receiver through a separately usable control. The original event paths can disappear while the saved consumer remains responsive. H7 exercises a different, normal receiver in a different public scope. No statement covers owners outside the captured scopes, native or shared application dispatch without an individually verified receiver suffix, unaudited capture origins or production populations. A consumer that has no observable public UI and no mapped registration motif cannot be independently ruled out. A remove/re-add of exactly the same listener between every observed checkpoint can leave the same observable path.',
 '','## Historical replay, identity checks and cost','');
for(const [key,s] of Object.entries(summary))lines.push('Collection '+key+' replayed '+s.history.caseWindows+' original historical windows. The single-arm semantic reports and raw Markdown matched R4 on '+s.history.unchangedSingle+'/'+s.history.caseWindows+'. The historical positive denominator is '+s.history.planned+'. Fresh sampled objects totalled '+s.fresh.r11.selectedObjects+'. Paired comparison used '+construction[key].pairedHeapsRead+' additional heap parses; '+construction[key].matched+'/'+construction[key].completePairs+' pairs passed the preconditions. Reference acquisition took '+fmt(construction[key].extraReferenceMs/1000)+' s and wrote '+(construction[key].extraReferenceBytes/2**20).toFixed(1)+' MiB in this collection.','');
lines.push('Each arm saves six heap snapshots and discards six identity primers. The case tables charge the original arm’s additional mounted-state heap and the entire independent reference, compared with a five-heap R4 series. The reference-arm wall time includes collection and the independent scorer observation. Separate elapsed time for the usual mounted-state heap, attestation, and discarded primers was not recorded. The paired analysis is a separate bounded worker with 64 MiB per heap, 512 MiB cumulative input, a 90 s deadline and 768 MiB peak RSS. Base candidate analysis retains its R4 limits. Joint and base worker peaks are measured separately. Timing control alternates the stock R4 and paired R11 CLI order over the two acquisition bytes.',
 '','| Case | Serial wall median ms, R4 → paired | Peak worker RSS MiB | Median extra analysis ms |','|---|---:|---:|---:|');
for(const [id,v] of Object.entries(costs))lines.push('| '+[id,pair(v.r4.ms.median,v.r11.ms.median),pair((v.r4.peakKiB.max/1024).toFixed(1),(v.r11.peakKiB.max/1024).toFixed(1)),v.r11.extraMs.median].join(' | ')+' |');
lines.push('','In derived diagnostic copies of D1, H6 and the promoted S3, every reference heap object, registration and receiver identity was shifted by 2^32. All remapped paths, decisions and usual-arm ranks were checked without moving any production label. Reused epochs and digest mismatches returned unknown and retained the base ranks. These diagnostic encodings do not contribute extra test targets.',
 '','The full tracking suite passed '+qa.r11.pass+'/'+qa.r11.tests+' on R11 and '+qa.r4.pass+'/'+qa.r4.tests+' on R4. Both inherited failures are the separate high-in-degree scheduler regression and the missing scripts/rxjs-lineage-gc-control.mjs. The isolated R10 branch contains the scheduler fix. The early collector could not resolve transient DOM wrappers before a baseline. The final ordinary toolbar holds only its permanent UI controls. All scored inputs were captured after this correction. The experiment excludes live private apps and cancelled blind tests.',
 '','## Reproduction','',
 'Use the Windows checkout with the original sibling history directories and the offline dependency store. Every output directory must be new. The full replay verifies the local frozen manifests on both sides of every CLI invocation. Capturing into a new parent produces new object IDs and hashes; compare these separately with recapture mode.',
 '','~~~powershell','node --test test/paired-workflow.test.mjs test/retention-ranking.test.mjs test/listener-witness.test.mjs',
 'node src/cli.mjs candidates --rank-retention --series runs/locked/r11-held-a/H7/usual/series.json --paired-workflow runs/locked/r11-held-a/H7/pair.json --output runs/manual-pair',
 'node src/cli.mjs candidates --rank-retention --series runs/locked/r11-held-a/H7/usual/series.json --output runs/manual-single',
 'node examples/paired-lifecycle/replay.mjs runs/recheck runs/locked locked','~~~','',
 'A fresh collection uses capture.mjs with a new directory for each combination of development or held-out and order 0 or 1. For the separate final-freeze cohort use confirmation with orders 0 and 1. Keep r11-dev-a, r11-dev-b, r11-held-a, r11-held-b, r11-confirm-a and r11-confirm-b under that parent. Then pass the parent and recapture to replay.mjs. Acquisition needs only the cached published assets, Playwright and local Chromium. Machine results include every old miss, individual target ID/tie/rank, omission, guard reason, public state, arm construction time, actual resource work and the full unchanged base ranking.');
lines.push('','## Independent confirmation after the final scoring freeze','',
 'The three lexical-listener workflows were preregistered separately. Each arm dispatches ordinary browser events through the public EventTarget API. The reference uses removeEventListener. These cases have their own denominator and cannot pass the original gate. S2 has one visible main widget and a distinct background receiver on document. S3 has a live receiver in a different public scope.','',
 '| Acquisition and case | R4 → paired target ranks | Non-target @3 / @10 | Usual / reference capture s | Extra saved MiB, ready + reference | Before value (usual / reference) | Main / other after close (usual / reference) | Decision on main |',
 '|---|---|---|---|---:|---|---|---|');
for(const set of confirmationSets)for(const r of set.rows){
 const c=r.capture,ua=c.usualPost.at(-1),ra=c.referencePost.at(-1),a=r.r4.metrics,b=r.r11.metrics;
 const dec=r.r11.paired.decisions.find(d=>d.usualReceiver===r.r11.targets[0].id);
 lines.push('| '+[set.name+' '+r.id,pair(ranks(r.r4),ranks(r.r11)),pair(a.nonTarget3+'/'+a.nonTarget10,b.nonTarget3+'/'+b.nonTarget10),
   fmt(c.usual.ms/1000)+' / '+fmt(c.reference.ms/1000),(c.additionalSavedBytes.usualReady/2**20).toFixed(1)+' + '+(c.reference.bytes/2**20).toFixed(1),c.usualPre.value+' / '+c.referencePre.value,
   [ua.value,ua.other].join(', ')+' / '+[ra.value,ra.other].join(', '),dec?.reason??dec?.status??'unresolved'].join(' | ')+' |');}
for(const [batch,c] of Object.entries(confirmation.byCapture)){
 const a=c.summary.r4,b=c.summary.r11,d=c.summary.planned;
 lines.push('',batch+' with '+d+' preregistered positive objects: conservative Hit@3 '+pair(a.worstHit3,b.worstHit3)+', Hit@10 '+pair(a.worstHit10,b.worstHit10)+', conservative MRR '+pair(fmt(a.conservativeMRR),fmt(b.conservativeMRR))+'. Same-scope background receiver: '+c.scopeCounterexample+'.');
}
lines.push('','## Optional review of pair diagnostics','',
 'Top 3 and Top 10 count the entire visible ranked list at those cutoffs. Opening the paired diagnostic report exposes additional objects and individual path transitions even when no case enters the ranked list. Two events on one receiver take two transition rows. The machine file retains those rows in full.','',
 '| Acquisition | Population | All path transitions / receiver decisions | Pure normal non-target paths / decisions | Mixed non-target paths / decisions | Evidence-only objects outside selection |',
 '|---|---|---:|---:|---:|---:|');
for(const arm of ['a','b'])for(const [population,sample] of [['primary',summary[arm].fresh],['additional',confirmation.byCapture['r11-confirm-'+arm].summary]]){
 const q=sample.additionalPairDiagnostics;
 lines.push('| '+[arm,population,q.transitionRecords+' / '+q.objectDecisions,q.pureNormalNonTargetPaths+' / '+q.pureNormalNonTargetDecisions,
   q.mixedNonTargetPaths+' / '+q.mixedNonTargetDecisions,q.outsideSelection].join(' | ')+' |');
}
lines.push('','## CLI completion and selection limit','',
 'A bounded incomplete report returns native CLI exit code 2. A conditional rank in such a report covers only the sampled objects. Unselected positives and invalid comparisons remain in the planned denominator.','');
for(const arm of ['a','b']){
 const s=summary[arm],q=confirmation.byCapture['r11-confirm-'+arm].summary;
 const show=m=>Object.entries(m.cliOutcomes).map(([status,n])=>status+' ('+n+')').join(', ');
 lines.push('Collection '+arm+': historical CLI outcomes '+show(s.history.r11)+'. Primary '+show(s.fresh.r11)+'. Independent confirmation '+show(q.r11)+'. Primary selected '+s.fresh.r11.selectedPositive+' of '+s.fresh.planned+' labelled positives. The paired diagnostics found '+s.fresh.additionalPairDiagnostics.outsideSelection+' receivers with path evidence outside the fixed R4 sample.','');
}
const newPrimary=scoped.filter(r=>fresh(r)&&first(r));
lines.push('','## Public-library coverage on the first acquisition','');
for(const id of ['D1','H1','H6','H7']){
 const r=newPrimary.find(v=>v.id===id),obj=r.r11.targets[0],p=r.r11.paired;
 const matched=p.transitions.filter(t=>t.usualReceiver===obj.id&&t.status==='usual-persists-reference-path-absent').length;
 const screen=selectionAudit.find(x=>x.batch===r.batch&&x.id===id),sample=screen.targets.find(t=>t.id===obj.id);
 lines.push(id+' produced '+matched+' scoped action-dependent registration paths on the labelled receiver. R4 selected that object: '+obj.selected+'. R4 → R11 rank '+(r.r4.targets[0].rank??'miss')+' → '+(obj.rank??'miss')+'. Paired object result '+(obj.pairReason??obj.pairDecision)+'. Candidate screening: '+sample.reason+', family rank '+(sample.familyRank??'unknown')+' of '+screen.totalScreenedFamilies+' screened, '+screen.selectedGroups+' groups sampled.','');
}
await writeFile(join(dest,'comparison.md'),lines.join('\n').trimEnd()+'\n',{flag:'wx'});
console.log('case windows',scoped.length,'gates',JSON.stringify(gates));
