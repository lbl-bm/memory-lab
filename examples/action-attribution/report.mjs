import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,copyFile,constants} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {root,home,prior,refs,json,save,digest} from './tools.mjs';
import {methods,summarize,gaps,distribution,behavior} from './metrics.mjs';
const [source,dest,rawArg='runs',inputMode='locked']=process.argv.slice(2),input=resolve(source),out=resolve(dest);await mkdir(out);
const suites=await json(join(input,'suite/results.json')),defaults=await json(join(input,'defaults/results.json')),guards=await json(join(input,'guards/results.json'));
const expandedDir=process.argv[6]?resolve(process.argv[6]):join(input,'expanded');
const childRows=await json(join(expandedDir,'results.json')),branchReview={};
const rows=[],history=[],serial=[],quality={},gates={},resources={},inputs={},damage={
 invalid:guards.filter(g=>g.expected!=='retain-all-four-rows-for-review').every(g=>g.reason===g.expected&&g.requiredPairLine&&g.retainedSingle),
 masked:guards.filter(g=>g.expected==='retain-all-four-rows-for-review').every(g=>g.pairStatus==='compared'&&g.required===4&&g.attributed===0&&g.ranked.length===0)};
for(const rep of ['a','b']){
  const current=[],original=[];
  inputs[rep]={};
  for(const set of ['original','new']){
    const scored=await json(join(input,set+'-'+rep,'results.json'));current.push(...scored.rows);inputs[rep][set]=scored.manifestSha256;
    const timed=await json(join(input,'timing-'+set+'-'+rep,'results.json'));
    for(const t of timed.rows){
      const s=scored.rows.find(r=>r.id===t.id),data={};
      for(const m of methods){const v=t.methods[m];data[m]={ms:v.ms,rssKiB:v.rssKiB,identical:v.rankingHash===s.methods[m].rankingHash&&v.selectionHash===s.methods[m].selectionHash};}
      serial.push({rep,set,id:t.id,methods:data});
    }
  }
  for(const part of ['early','late']){
    const h=await json(join(input,'history-'+rep+'-'+part,'results.json'));original.push(...h.rows);
  }
  const oldRows=current.filter(r=>r.set==='original'),newRows=current.filter(r=>r.set==='new');
  branchReview[rep]={};for(const [label,set] of [['development','original'],['independent','new']]){
    const part=childRows.filter(r=>r.rep===rep&&r.set===set);branchReview[rep][label]={};
    for(const m of ['r13','r14']){
      const sums={};for(const v of part)for(const [k,n] of Object.entries(v.methods[m]))sums[k]=(sums[k]??0)+n;
      branchReview[rep][label][m]=sums;
    }
  }
  const groups={development:oldRows,independent:newRows,fresh:current,history:original,all:[...original,...current]};
  quality[rep]=Object.fromEntries(Object.entries(groups).map(([k,rs])=>[k,Object.fromEntries(methods.map(m=>[m,summarize(rs,m)]))]));
  const delta=gaps(current,'r13','r14'),a=gaps(oldRows,'r13','r14'),b=gaps(newRows,'r13','r14'),oracleChecks=behavior(newRows);
  const beforeFull=gaps(oldRows.filter(x=>x.comparability.r11Full),'r11','r14');
  const essential=['S3','T1','F1','M1'].every(id=>oldRows.find(x=>x.id===id)?.methods.r14.targets.some(t=>t.positive&&t.tie?.[1]===1));
  const reversals=['N3','N4'].every(id=>newRows.find(r=>r.id===id)?.methods.r14.targets.every(t=>t.positive?t.tie?.[1]===1:!t.rank));
  const safe=['N5','N6','N8','N9'].every(id=>newRows.find(r=>r.id===id)?.methods.r14.ranked.length===0);
  const raw=current.every(r=>r.audit && !r.audit.failures.length&&r.audit.visible===r.methods.r14.expanded.rawUnits&&
    ['rawPaths','rawReceivers','rawOtherPaths','rawOtherReceivers'].every(f=>r.methods.r13.expanded[f]===r.methods.r14.expanded[f]));
  const bounded=current.every(r=>{const o=r.methods.r4,n=r.methods.r14;return n.objects===o.objects&&n.groups===o.groups&&n.objects<=64&&n.groups<=16&&n.perGroup<=8&&n.work.totalGraphWork<=200000&&n.work.indexProbes+n.work.slotEdges<=12000&&
    n.work.withinColdLimit&&n.added.length===n.displaced.length&&n.added.length<=2&&n.rssKiB<=786432&&n.ms<=60000&&r.capture.reference.savedHeaps===0&&r.capture.reference.actualSnapshotCalls===0&&r.capture.reference.referenceProfilerCalls===0;});
  const lowered=d=>d.reviews.some(x=>x.delta<0)&&!d.reviews.some(x=>x.delta>0);
  const criteria={allRunsProduced:current.length===21&&current.every(r=>r.status==='produced'),originalScoresReproduced:oldRows.every(r=>r.previousScoreMatches),
    historyR4Exact:original.length===144&&original.every(r=>r.exact),historyCompatibleR11Exact:original.filter(r=>r.fullR11Replay).every(r=>r.fullExact),
    preserveOldAndComparableHits:essential&&delta.losses.length===0&&beforeFull.losses.length===0,newIndependentConservativeGain:b.gains.some(v=>v.k===3)&&b.gains.some(v=>v.k===10),
    noAdditionalTopNonTargets:!delta.increasedTop.length,lowerNonTargetExpandedInEachSet:lowered(a)&&lowered(b),identicalRawAndAuditedVisible:raw,
    allPossibleBranchesCharged:childRows.filter(r=>r.rep===rep).every(r=>['raw','rawPossibleOtherPaths','rawPossibleOtherReceivers','rawCheckpointPathRows','rawOtherCheckpointPathRows'].every(k=>r.methods.r13[k]===r.methods.r14[k])&&['manual','manualPossibleOtherPaths','manualPossibleOtherReceivers','manualOtherCheckpointPathRows'].every(k=>r.methods.r14[k]<=r.methods.r13[k])),
    switchAndSafety:oracleChecks.switchedSelectionOnSameBuild&&reversals&&safe,publicBehavior:oracleChecks.checks.every(x=>x.valid),withinBudgets:bounded,
    invalidAndAblatedReceipts:damage.invalid&&damage.masked,defaultOutputs:defaults.every(x=>x.identical),serialMatches:serial.filter(t=>t.rep===rep).every(t=>methods.every(m=>t.methods[m].identical))};
  gates[rep]={criteria,passed:Object.values(criteria).every(Boolean),delta,versusR11Comparable:beforeFull,behavior:oracleChecks};
  const histFull=original.filter(r=>r.fullR11Replay);gates[rep].historicalNativeR11={windows:histFull.length,exact:histFull.filter(r=>r.fullExact).length};
  const freshCost={};
  for(const arm of ['usual','reference']){
    const values=newRows.map(r=>r.capture[arm]),total=k=>values.reduce((sum,v)=>sum+v[k],0);
    freshCost[arm]={arms:values.length,wallMs:total('elapsedMs'),rssPeakKiB:Math.max(...values.map(v=>v.rssKiB)),
      savedHeaps:total('savedHeaps'),actualSnapshotCalls:total('actualSnapshotCalls'),probeCalls:total('requestCount'),responses:total('responses'),
      responseRows:total('responseRows'),listenerRows:total('listenerRows'),responseBytes:total('responseBytes'),requestBytes:total('requestBytes')};
  }
  resources[rep]={freshAcquisition:freshCost,stageWork:Object.fromEntries(['r13','r14'].map(m=>[m,distribution(current.map(r=>r.methods[m].work.totalGraphWork))])),
    accountingDelta:distribution(current.map(r=>r.methods.r14.work.charged-r.methods.r13.work.charged))};
  rows.push(...current);history.push(...original);
}
const timing=Object.fromEntries(methods.map(m=>[m,{cliMs:distribution(serial.map(r=>r.methods[m].ms)),workerPeakKiB:distribution(serial.map(r=>r.methods[m].rssKiB))}]));
const versions={collectorNode:(await json(join(home,'frozen-a.json'))).node,browser:(await json(join(resolve(rawArg),'r14-a/N1/usual/capture.json'))).profile,scorerNode:process.version};
const report={version:1,refs,versions,inputMode,commands:{capture:'node examples/local-release/capture.mjs NEW_DIRECTORY a|b capture all disclosure',score:'node <frozen>/src/cli.mjs candidates --rank-retention --series <usual/series.json> [--local-reference <pair.json> | --paired-workflow <full-reference-pair.json>] --output <directory>',invocations:'<run-output>/<set>-<repeat>/<case>/<method>-invocation.json',expand:'node examples/action-attribution/expand.mjs <candidates.json>',replay:'node examples/action-attribution/replay.mjs NEW_OUTPUT RAW_DIRECTORY locked'},childRows,branchReview,prereg:'902886f76147b8191e164342fb7a50e2401d2577',inputCommit:'16d47784bc78fe4fdda3332547309968143ae858',inputs,rows,history,serial,quality,gates,resources,timing,guards,defaults,suites,
 decision:Object.values(gates).every(g=>g.passed)?'conditional-improvement-retain-default-r4':'no-net-improvement-retain-r4',
 definitions:{review:'Both versions use complete pairedWorkflow.transitions and decisions from candidates.json. Every original row is retained. R14 renders the full table at the same expansion and counts all unknown, unmapped and attributed rows as requiring review. Every discharged path is independently rechecked against complete raw inventories and four ordinary typed-edge heaps; decision rows cite exact path indices. P0 is separate when an entire pair is invalid. A path and a decision may refer to the same person-reviewed object; units are recorded separately. Projected review time for people was not measured.',
 unknown:'Positive unranked / all prespecified positive targets includes ambiguous and weak controls. Unknown comparison and unknown expanded row counts are separate. The anomaly assessment always remains unknown.',
 scope:'Local absence refers to a specific owner, source and sampled event membership. Callback identity is available only on the ordinary process. Reference callback identity, uninterrupted enrollment, other object holders, business lifetime and causal necessity are unknown. A side public output does not authenticate a callback in the reference process. The closed set of uniquely matching changes allows conditional attribution to this action. Caller-controlled receipts and visible outputs are trusted.',
 comparator:'R4, R13 and R14 go through their frozen CLIs on the same ordinary heap bytes. R13/R14 also share the exact local pair. R11 uses the previously frozen same-build full reference only for S3/T1/C1 in each old batch. The rest of the local-only cases retain all targets and actual incompatible R11 CLI single-arm fallbacks. Historic R4/R11/R13 are previously recorded original-byte CLI values; R14 reruns every historical single and all compatible native full-reference cases separately.',
 costs:'Ranker resource figures include the normal cold census and all charged local work. Independent evaluation additionally verifies all file hashes and checks exact ordinary strong slots by linear scans of original heaps; those extra evaluation scans are never used for candidate entry or ranking. Browser collector, Node ranking worker and elapsed CLI clocks differ; measured separately. Historical lack of an expanded view yields no claimed review reduction.',
 execution:'The first cross-volume archive could not resolve the existing Playwright dependency and produced no ranking. Retained failed invoices are separate in runs/verification. The scored replay used verified source archives under the D worktree configs directory and the same original hashes. No historical reference snapshot was created or uploaded.'}};
await copyFile(join(expandedDir,'expanded.md'),join(out,'expanded.md'),constants.COPYFILE_EXCL);
await save(join(out,'results.json'),report);const {render}=await import('./render.mjs');await writeFile(join(out,'comparison.md'),render(report),{flag:'wx'});
console.log(report.decision,JSON.stringify(Object.fromEntries(Object.entries(gates).map(([k,g])=>[k,g.criteria]))));
