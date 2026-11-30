import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {render} from './render.mjs';
const [runsArg,outArg]=process.argv.slice(2);if(!runsArg||!outArg)throw Error('Usage: report.mjs EVALUATION_PARENT EXISTING_OUTPUT');
const runs=resolve(runsArg),out=resolve(outArg),json=async p=>JSON.parse(await readFile(p,'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const methods=['r4','r7','r8','default'],sets=[];let refs;
const gates={r4TargetRegressions:[],reviewRegressions:[],partialOrFailed:[],selectionOrPrefixChanges:[],defaultChanges:[],resourceFailures:[],conditionalLosses:[]};
function gap(o,instance){
  if(!instance)return 'not-selected';
  const p=instance.path?.path??instance.path?.witnessPath,edges=p?.edges??[];
  if(!edges.length)return 'no-literal-path-in-budget';
  if(edges[0].source.type==='native')return 'declared-native-root-outside-profile';
  if(edges.some(e=>['weak','hidden','shortcut'].includes(e.type)))return 'opaque-or-weak-route';
  if(edges.some(e=>e.type==='context'))return 'lexical-context-outside-profile';
  if(edges.some(e=>e.source.type==='native'||e.target.type==='native'))return 'native-hop-outside-profile';
  if(!edges.some(e=>e.type==='element'&&e.source.type==='object'&&e.source.name==='Array'))return 'no-array-membership';
  if(edges.at(-1).type!=='internal'||edges.at(-1).nameOrIndex!=='bound_this')return 'no-supported-bound-receiver';
  return 'other-template-or-stage-eligibility';
}
for(const split of ['history34','history56','history7','fresh']){
  const part=await json(join(runs,'eval-'+split,'results.json'));refs??=part.refs;assert.deepEqual(refs,part.refs);
  for(const set of part.sets){
    sets.push(set);
    for(const row of set.rows){
      const path=[set.name,row.id];
      if(row.status!=='paired'){gates.partialOrFailed.push(path);continue;}
      if(!row.sameSelection||!row.r4Prefix)gates.selectionOrPrefixChanges.push(path);
      if(!row.defaultEvidenceSame||!row.defaultOrderSame)gates.defaultChanges.push(path);
      const a0=row.r4.metrics,b0=row.r8.metrics;
      row.deltaR8minusR4=Object.fromEntries(['hit3','hit10','worstHit3','worstHit10','worstReciprocal','negativeCase3','negativeCase10','nonTarget3','nonTarget10','normalLabels3','normalLabels10','selectedPositive','pathMissing'].map(k=>[k,b0[k]-a0[k]]));
      row.deltaR8minusR4.worstMRR=a0.positive?(b0.worstReciprocal-a0.worstReciprocal)/a0.positive:null;
      const o=row.r8.resources;
      if(o.combinedEdges>o.totalEdgeLimit||o.replaySlots>8192||o.indexBytes>8*1024**2||row.r8.selected>64||o.maxRssKiB>768*1024)gates.resourceFailures.push(path);
      const dst=join(runs,'eval-'+split,set.name,row.id,'r8');
      const entries=await readdir(dst);const raw=await json(join(dst,entries[0],'candidates.json'));
      const instances=raw.groups.flatMap(g=>g.instances);
      for(const [i,t] of row.r8.targets.entries()){
        const r=row.r4.targets[i],conditional=row.r7.targets[i];
        t.gap=t.rank?null:t.offlineEvidence?.reason??(!t.present?'absent-at-followup':gap(o,instances.find(v=>v.nodeId===t.id)));
        if(t.positive && [3,10].some(k=>r.tie && r.tie[1]<=k && (!t.tie||t.tie[1]>k)))gates.r4TargetRegressions.push([...path,t.id]);
        if(t.positive && conditional.rank && !t.rank)gates.conditionalLosses.push([...path,t.id]);
      }
      const isNegative=!row.positive.some(Boolean),mixed=row.positive.includes(false)&&!isNegative;
      const a=row.r4.metrics,b=row.r8.metrics;
      if((isNegative||mixed) && (b.nonTarget3>a.nonTarget3||b.nonTarget10>a.nonTarget10||b.normalLabels3>a.normalLabels3||b.normalLabels10>a.normalLabels10))
        gates.reviewRegressions.push({set:set.name,id:row.id,kind:isNegative?'negative':'mixed',nonTarget3:b.nonTarget3-a.nonTarget3,nonTarget10:b.nonTarget10-a.nonTarget10,normalLabels3:b.normalLabels3-a.normalLabels3,normalLabels10:b.normalLabels10-a.normalLabels10});
    }
  }
}
const full=sets.flatMap(s=>s.rows.map(r=>({set:s,...r})));
function stats(nums){
  const n=nums.slice().sort((a,b)=>a-b),at=q=>n.length?n[Math.ceil(q*n.length)-1]:null;
  return {p50:at(.5),p95:at(.95),max:n.at(-1)??null,sum:nums.reduce((a,b)=>a+b,0)};
}
function summarize(rows,method){
  const pairs=rows.filter(r=>r.status==='paired'),values=pairs.map(r=>r[method]),sum=f=>values.reduce((n,v)=>n+f(v),0);
  const metrics=Object.fromEntries(Object.keys(values[0]?.metrics??{}).map(k=>[k,sum(v=>v.metrics[k])]));
  const denominator=rows.reduce((n,r)=>n+r.positive.filter(Boolean).length,0);
  const count=key=>sum(v=>v.targets.filter(t=>t.positive&&t.state===key).length);
  return {...metrics,denominator,cases:rows.length,paired:pairs.length,cliExit0:values.filter(v=>v.exit===0).length,cliExit2:values.filter(v=>v.exit===2).length,negativeCases:rows.filter(r=>!r.positive.some(Boolean)).length,
    missingPositiveOutput:denominator-(metrics.positive??0),mrr:denominator?metrics.reciprocal/denominator:null,worstMRR:denominator?metrics.worstReciprocal/denominator:null,
    positiveUnselected:count('not-selected'),positiveAbsent:count('absent-at-followup'),positiveOtherUnranked:count('selected-other-unranked'),
    elapsedMs:stats(values.map(v=>v.ms)),rssKiB:stats(values.map(v=>v.resources.maxRssKiB)),edgeWork:stats(values.map(v=>v.resources.combinedEdges??v.resources.literalEdges)),
    replaySlots:stats(values.map(v=>v.resources.replaySlots??0)),indexBytes:stats(values.map(v=>v.resources.indexBytes??0)),
    addedHeapReads:sum(v=>(v.resources.stageReads??0)-(v.resources.sharedReads??0)),deniedSources:sum(v=>v.resources.deniedSources??0),
    selected:sum(v=>v.selected),sampledCaseBudget:64*rows.length,omittedGroups:sum(v=>v.omittedGroups),omittedWithinGroups:sum(v=>v.omittedInGroups),
    truncated:values.filter(v=>v.omittedGroups||v.omittedInGroups).length,unknownRows:sum(v=>v.unrankedUnknown),unknownAnomaly:values.filter(v=>v.unknown).length,
    literalIncomplete:sum(v=>v.resources.incompleteLiteral),literalUnavailable:sum(v=>v.resources.missingLiteral)};
}
const aggregate={};
for(const capture of ['primary','repeat']){
  const one=full.filter(r=>r.set.name.endsWith('repeat')===(capture==='repeat'));
  const scopes={all:one,history:one.filter(r=>r.split==='historical'),fresh:one.filter(r=>r.split!=='historical'),
    development:one.filter(r=>r.split==='development'),heldOut:one.filter(r=>r.split==='held-out'),
    heapOnly:one.filter(r=>!r.inputs?.listenerInventory&&!r.inputs?.cleanup&&!r.inputs?.probeAccounting),
    r7Fresh:one.filter(r=>r.set.name.startsWith('r7-'))};
  aggregate[capture]=Object.fromEntries(Object.entries(scopes).map(([name,rows])=>[name,Object.fromEntries(methods.map(m=>[m,summarize(rows,m)]))]));
}
const heldoutGain=Object.values(aggregate).every(s=>s.heldOut.r8.worstMRR>s.heldOut.r4.worstMRR);
const accepted=heldoutGain && ['r4TargetRegressions','reviewRegressions','partialOrFailed','selectionOrPrefixChanges','defaultChanges','resourceFailures'].every(k=>!gates[k].length);
const freshParent=resolve(process.argv[4]??'runs');
const primary=await json(join(freshParent,'r8-primary','freeze.json')),repeat=await json(join(freshParent,'r8-repeat','freeze.json'));
for(const [name,manifest] of [['r8-primary',primary],['r8-repeat',repeat]]){
  const expected=sets.find(v=>v.name===name);
  assert.equal(sha(await readFile(join(freshParent,name,'freeze.json'))),expected.manifestSha256);
  assert.equal(manifest.cases.length,expected.rows.length);
}
const different=primary.cases.flatMap(c=>Object.entries(c.files).filter(([k])=>k.endsWith('.heapsnapshot')).map(([k,v])=>repeat.cases.find(x=>x.id===c.id)?.files[k]!==v));
const plain=await json(join(runs,'default-check','results.json')),tests=await json(join(runs,'baseline-tests','results.json'));
const testBytes=await readFile(join(runs,'unit-tests.log'));
const log=testBytes.toString('utf8'),extract=k=>Number(/\d+/.exec(log.split(/\r?\n/).find(s=>new RegExp(k+' \\d+$').test(s))??'')?.[0]??NaN);
const paths=full.flatMap(r=>r.r8?.targets??[]).filter(t=>t.positive&&!t.rank).reduce((m,t)=>({...m,[t.gap]:(m[t.gap]??0)+1}),{});
const serialLatency=await json(join(runs,'serial-latency','results.json'));
const summary={refs,serialLatency,preregistration:'5b60ba2',decision:accepted?'passed opt-in gate':'retain R4 default; R8 is experimental only',heldoutGain,gates,aggregate,
 coverage:{scheduled:full.length,paired:full.filter(r=>r.status==='paired').length,heaps:full.reduce((n,r)=>n+r.heaps,0),newSnapshotPairs:different.length,newSnapshotPairsDifferent:different.filter(Boolean).length,positiveMissReasons:paths},
 defaultChecks:plain.map(({caseId,sameJSON,sameMarkdown})=>({caseId,sameJSON,sameMarkdown})),
 tests:{full:{tests:extract('tests'),pass:extract('pass'),fail:extract('fail'),logSha256:sha(testBytes)},reproductions:tests},sets};
await writeFile(join(out,'results.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});
await writeFile(join(out,'comparison.md'),render(summary),{flag:'wx'});
console.log(JSON.stringify({decision:summary.decision,coverage:summary.coverage,reviewRegressions:gates.reviewRegressions,tests:summary.tests.full}));
