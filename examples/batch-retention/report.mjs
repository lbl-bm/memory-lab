import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {json,asHash} from './score.mjs';
import {save,sha} from '../paired-lifecycle/collect.mjs';

const [dest='runs/published',rootArg='runs',evalArg='runs/scored',checkArg='runs/checks',lockArg='examples/batch-retention/inputs.json']=process.argv.slice(2);
const out=resolve(dest),root=resolve(rootArg),checks=resolve(checkArg);await mkdir(out,{recursive:true});
const lock=await json(lockArg),rows=await json(join(evalArg,'scores.json'));
const readCheck=k=>json(join(checks,k+'.json'));
const [history,controls,io,collectionIO,tests]=await Promise.all(['history','controls','io','collection-io','tests'].map(readCheck));
const sum=xs=>xs.reduce((s,v)=>s+v,0),median=xs=>{const ys=xs.toSorted((a,b)=>a-b),i=Math.floor(ys.length/2);return ys.length%2?ys[i]:(ys[i]+ys[i-1])/2;};
const summarize=xs=>({min:Math.min(...xs),median:median(xs),max:Math.max(...xs),total:sum(xs)});
const methods=['r4','r17','conservative','structural'],horizons=['series','extended'],reps=['a','b'];
const summaries=[],captures=[],caseRows=[];
function total(group,m,h){
  const all=group.map(x=>x.outputs[h][m]),p=all.filter(x=>x.status==='produced'),mm=p.map(r=>r.metrics);
  const add=k=>sum(mm.map(x=>x[k])),vector=k=>[0,1,2].map(i=>sum(mm.map(x=>x[k][i])));
  const denom=sum(group.map(x=>x.oracle.targets.length)),good=group.filter(x=>!x.oracle.positive),mixed=group.filter(x=>x.mode==='mixed');
  const by=(set,k)=>[0,1,2].map(i=>sum(set.map(x=>x.outputs[h][m].metrics?.[k][i]??0)));
  const targets=p.flatMap(x=>x.targets),misses=targets.filter(x=>!x.tie),costs=p.flatMap(x=>x.work?[x.work]:[]);
  return {windows:group.length,produced:p.length,failures:all.filter(x=>x.status!=='produced'),positive:denom,selected:add('selected'),hits:vector('hits'),
    mrr:sum(mm.map(x=>x.rr))/denom,normalAndMixedReview:vector('review'),negativeOnlyReview:by(good,'review'),mixedWindowReview:by(mixed,'review'),
    baseNonTargetPaths:add('baseNonTarget'),newDistinctNonTargetPaths:add('extraNonTarget'),newDistinctPaths:add('extraAll'),
    allNonTargetEvidence:add('visibleEvidenceNonTarget'),visibleEvidencePaths:add('evidencePaths'),rawCheckpointRows:add('rawCheckpointRows'),
    candidateDecisionRows:add('decisionRows'),normalDecisionRows:add('normalDecisionRows'),unknownDecisions:sum(p.map(x=>x.unknownDecisions)),
    unselectedMisses:misses.filter(t=>!t.selected).length,selectedMisses:misses.filter(t=>t.selected).length,
    runtimeMs:summarize(p.map(x=>x.ms)),workerPeakKiB:summarize(p.map(x=>x.peakKiB)),
    groups:summarize(p.map(x=>x.groups)),objects:summarize(p.map(x=>x.objects)),maxFamily:Math.max(...p.map(x=>x.peakFamily)),
    literalScans:summarize(p.map(x=>x.edges)),newGraph:costs.length?summarize(costs.map(x=>x.charged)):null,
    combinedGraph:costs.length?summarize(costs.map(x=>x.totalGraphWork)):null,
    newWorkByCheckpoint:costs.length?costs[0].stages.map((_,i)=>sum(costs.map(x=>x.stages[i]))):null,
    extraWorkOutsideCheckpoint:costs.length?sum(costs.map(x=>x.charged-sum(x.stages))):null,
    digestReads:sum(costs.map(x=>x.hashedReads)),digestBytes:sum(costs.map(x=>x.hashedBytes))};
}
for(const rep of reps) {
  const group=rows.filter(x=>x.rep===rep),cc=[];
  for(const h of horizons)for(const method of methods)summaries.push({rep,horizon:h,method,...total(group,method,h)});
  for(const r of group) {
    const c=await json(join(root,rep,r.id,'capture.json'));cc.push(c);
    const results={};
    for(const h of horizons){
      results[h]=Object.fromEntries(methods.map(m=>{const x=r.outputs[h][m];return [m,{
        ...x,argv:undefined,targets:x.targets,physicalFile:x.result&&x.result.split('/').at(-1)}];}));
    }
    const csvWork=(await json(join(root,rep,r.id,'series.json'))).batchWork;
    caseRows.push({rep,id:r.id,family:r.family,mode:r.mode,positive:r.oracle.positive,sha256:r.input,extendedSha256:r.extendedInput,
      actualWork:csvWork.points.map(x=>({phase:x.phase,cycle:x.cycle,counters:x.samples,fenceAcks:x.taskAcks,frames:x.frames})),
      externalTargetIds:r.oracle.targets,oracle:{stages:r.oracle.stages,after:r.oracle.audit,main:r.oracle.main,side:r.oracle.side,scorerMs:r.oracle.scorerMs},
      cost:{timings:c.timings,protocol:c.cost,session:c.cdp,collectorPeakKiB:c.collectorPeakKiB,browserMemory:c.resource,wallMs:c.wallMs},
      methods:results});
  }
  const primary=cc.flatMap(c=>c.timings.slice(0,6)),extra=cc.map(c=>c.timings[6]);
  const by=(set,k)=>sum(set.map(x=>x[k]));
  captures.push({rep,windows:cc.length,workRounds:4*cc.length,delivered:8*cc.length,primaryHeaps:primary.length,additionalHeaps:extra.length,
    primaryBytes:by(primary,'bytes'),additionalBytes:by(extra,'bytes'),primaryHeapMs:by(primary,'heapMs'),additionalHeapMs:by(extra,'heapMs'),
    primaryCheckpointMs:by(primary,'withQuietMs'),additionalCheckpointMs:by(extra,'withQuietMs'),quietCDPCalls:sum(cc.map(c=>c.cost.quiet.calls)),
    quietRequestBytes:sum(cc.map(c=>c.cost.quiet.requestBytes)),quietResponseBytes:sum(cc.map(c=>c.cost.quiet.responseBytes)),quietWallMs:sum(cc.map(c=>c.cost.quiet.ms)),
    allCaptureWall:summarize(cc.map(c=>c.wallMs)),collectorPeakKiB:Math.max(...cc.map(c=>c.collectorPeakKiB)),
    maxIndividualBrowserPeakKiB:Math.max(...cc.map(c=>c.resource.maxIndividualPeakKiB??0)),measuredBrowserMemory:cc.filter(c=>c.resource.status==='measured').length,
    cdpCalls:sum(cc.map(c=>c.cdp.calls)),cdpHeapEventBytes:sum(cc.map(c=>c.cdp.eventBytes)),node:cc[0].node,chromium:cc[0].version.product,js:cc[0].version.jsVersion,
    scorerOnlyHeapParses:group.length*7,scorerOnlyRecords:sum(group.flatMap(r=>r.oracle.stages.map(s=>s.nodes+s.edges))),scorerOnlyMs:sum(group.map(r=>r.oracle.scorerMs))});
}
const budget=rows.every(r=>horizons.every(h=>methods.every(m=>{const v=r.outputs[h][m];return v.status==='produced'&&v.groups<=16&&v.objects<=64&&v.peakFamily<=8&&(!v.work||v.work.totalGraphWork<=200000);})));
const rankedBase=rows.every(r=>horizons.every(h=>['r17','conservative'].every(m=>r.outputs[h][m].rankingHash===r.outputs[h].r4.rankingHash)));
const selectedUnchanged=rows.every(r=>horizons.every(h=>methods.every(m=>r.outputs[h][m].selectionHash===r.outputs[h].r4.selectionHash)));
const controlsGood=controls.every(c=>c.same),physicalGrowthTwins=controls.filter(c=>c.kind==='identical-input-counterfactual');
const check={all36:rows.length===36,252:lock.rows.length*7===252,allCli:rows.every(r=>horizons.every(h=>methods.every(m=>r.outputs[h][m].status==='produced'))),
  sameSelection:selectedUnchanged,ordinaryR4R17Guard:rankedBase,budget,allHistory:history.length===128&&history.every(x=>x.same),
  controls:controlsGood,io:io.length===8&&io.every(x=>x.same),captureIO:collectionIO.every(x=>x.same),
  structuralIndistinguishability:physicalGrowthTwins.every(x=>x.same&&x.lateWitness?.count===4&&x.lateWitness?.rendered===322&&
    x.matchedRouteShape===(x.horizon==='series'||x.independentControl.endsWith('lateReplace'))),
  focused:tests.find(t=>t.which==='focused').fail===0,independentR10:tests.find(t=>t.which==='bounded').fail===0};
assert.ok(Object.values(check).every(Boolean),JSON.stringify(check));
const outcomes=reps.map(rep=>{
  const s=m=>summaries.find(y=>y.rep===rep&&y.horizon==='series'&&y.method===m),a=s('r4');
  return Object.fromEntries(['conservative','structural'].map(m=>{const b=s(m);
    return [m,{rep,hitDelta:b.hits.map((n,i)=>n-a.hits[i]),mrrDelta:b.mrr-a.mrr,reviewDelta:b.normalAndMixedReview.map((n,i)=>n-a.normalAndMixedReview[i]),
      newExpandedNormal:b.newDistinctNonTargetPaths,passes:b.hits.some((n,i)=>i>0&&n>a.hits[i])&&b.hits.every((n,i)=>n>=a.hits[i])&&
        b.mrr>=a.mrr&&b.normalAndMixedReview.every((n,i)=>n<=a.normalAndMixedReview[i])&&b.newDistinctNonTargetPaths===0}];}));
});
const report={schema:'memory-lab-quiet-batches/1',preregistration:'0fef2b0',rankingFreeze:'01a5538346f0cc3844360cd892168fa75502c4d9',
  byteFreeze:'c5afdab',baselines:{r4:'bf4010cbd2e2352be84d0b52c4109aa41fa093e5',r17:'05fe2f11682359d2afabfc0d26bbc7ff68ae03a2'},
  correctnessOnly:{branch:'fix/isolated-bounded-edge-scheduler',commit:'54903ea306b22281ab324df7e30cf64b08c56142',source:'b318fbf1c60bfc7c6d38e1c48ec91839fcc96eaa',
    files:['src/candidate-paths.mjs','test/fair-path-scheduling.test.mjs'],merged:false},adopted:false,check,outcomes,summaries,captures,caseRows,
  history,controls,io,collectionIO,tests,manifestSha:sha(await readFile(lockArg)),
  caveats:['Open-store future use stays unresolved. A measured same-ID path and completed equal driver units do not establish a business leak, unlimited growth or global quiescence.',
  'The two primary deliveries and writes per round are matched. An actual secondary history read visits a variable number of existing entries as the history grows; consumer read volume, housekeeping and CPU need not be equal. The proof certifies only the issued operation.',
  'The ordinary path pass must already execute; exhaustive cohort scanning is not available for every root or absent object. Supported paths have at most two object property/element hops. Omitted candidates remain outside coverage.',
  'Status and samples are caller-declared observations. The OS cache was not flushed. Browser RSS is a sampled working set and per-process peak. Oracle reads, I/O calibrations, extra followup and test costs are outside cold scoring.']};
await save(join(out,'results.json'),report);
const md=['# R18 逐案对照','',
  '每格依次为 Hit@1／3／10、保守 MRR。最后三列为诊断排序前列相对 R4 的非目标增量、可展开的新非目标路径、外部判分确认的后续动作。所有未命中计 0。','',
  '| 批次与窗口 | 时点 | 正目标 | R4 | R17 | R18 保守 | R18 结构排序 | 非目标增量 @1/3/10 | 新非目标路径 | 后续动作 |',
  '|---|---|---:|---|---|---|---|---|---:|---|'];
for(const r of caseRows)for(const h of horizons){const m=r.methods[h],one=x=>x.metrics.hits.join('/')+' · '+(x.metrics.denom?(x.metrics.rr/x.metrics.denom).toFixed(3):'—'),
  v=m.structural.metrics,action=r.oracle.after.map(x=>x.event+(x.when?' '+x.when:'')).filter((x,i,a)=>a.indexOf(x)===i).join(', ');
  md.push('| '+[r.rep+'/'+r.id,h,v.denom,...methods.map(n=>one(m[n])),v.review.map((n,i)=>n-m.r4.metrics.review[i]).join('/'),v.extraNonTarget,action||'—'].join(' | ')+' |');}
await writeFile(join(out,'case-results.md'),md.join('\n')+'\n',{flag:'wx'});
console.log('checks',check,'outcomes',outcomes);
