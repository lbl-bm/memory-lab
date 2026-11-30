import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {auditCaptures} from './capture-audit.mjs';
import {render} from './render.mjs';
const [runsArg,outArg,cap='runs']=process.argv.slice(2);
if(!runsArg||!outArg)throw Error('Usage: report.mjs EVALUATION_PARENT EXISTING_OUTPUT [CAPTURE_PARENT]');
const runs=resolve(runsArg),out=resolve(outArg),json=async p=>JSON.parse(await readFile(p));
const plan=await json(new URL('plan.json',import.meta.url)),methods=['r4','r7','r8','r9','default'];
const sets=[],flat=[],issues={unpaired:[],selection:[],r4Prefix:[],r8Visible:[],internalR8:[],defaultChange:[],budget:[],anomaly:[],oracleMismatch:[],oracleOutside:[],r8HitLoss:[],r4HitLoss:[],extraReviewR8:[],extraReviewR4:[]};
let refs;
for(const split of ['history34','history56','history7','history8','prefix','full']){
 const part=await json(join(runs,'eval-'+split,'results.json'));refs??=part.refs;assert.deepEqual(part.refs,refs);
 for(const s of part.sets){
  sets.push(s);
  for(const row of s.rows){
   const ref={set:s.name,id:row.id,horizon:s.horizon};flat.push({...row,...ref});
   if(row.status!=='paired'){issues.unpaired.push(ref);continue;}
   for(const [key,field] of [['selection','sameSelection'],['r4Prefix','r4Prefix'],['r8Visible','allR8Visible'],['internalR8','internalR8Exact'],['defaultChange','defaultExact']])if(!row[field])issues[key].push(ref);
   const v=row.r9.resources;
   if(row.r9.selected>64||row.r9.groups>16||v.combinedEdges>200000||v.replaySlots>8192||v.identityEntries>8192||v.indexBytes>8*1024**2||v.maxRssKiB>768*1024||v.elapsedMs>60000||row.checkpoints>12||row.r8.resources.replaySlots!==v.replaySlots||row.r8.resources.literalEdges!==v.literalEdges)issues.budget.push(ref);
   if(methods.some(m=>!row[m].unknown))issues.anomaly.push(ref);
   for(const a of row.audit??[]){if(a.status==='contradicted')issues.oracleMismatch.push({...ref,...a});if(a.status==='outside-oracle-owner')issues.oracleOutside.push({...ref,...a});}
   const mixed=row.positive.includes(true)&&row.positive.includes(false),negative=!row.positive.includes(true);
   row.deltas={};
   for(const previous of ['r4','r8']){
    const old=row[previous],current=row.r9;
    const d=Object.fromEntries(['hit3','hit10','worstHit3','worstHit10','worstReciprocal','negativeCase3','negativeCase10','nonTarget3','nonTarget10','normalLabels3','normalLabels10','selectedPositive'].map(k=>[k,current.metrics[k]-old.metrics[k]]));
    d.worstMRR=old.metrics.positive?d.worstReciprocal/old.metrics.positive:null;row.deltas[previous]=d;
    if((negative||mixed)&&[d.nonTarget3,d.nonTarget10,d.normalLabels3,d.normalLabels10].some(n=>n>0))issues[previous==='r8'?'extraReviewR8':'extraReviewR4'].push({...ref,kind:negative?'negative':'mixed',nonTarget3:d.nonTarget3,nonTarget10:d.nonTarget10,normalLabels3:d.normalLabels3,normalLabels10:d.normalLabels10});
    for(const [i,t] of old.targets.entries()){
     if(!t.positive)continue;
     const n=current.targets[i];if([3,10].some(k=>(t.rank&&t.rank<=k&&(!n.rank||n.rank>k))||(t.tie&&t.tie[1]<=k&&(!n.tie||n.tie[1]>k))))
      issues[previous==='r8'?'r8HitLoss':'r4HitLoss'].push({...ref,id:row.id,target:t.id});
    }
   }
  }
 }
}
function stats(ns){const a=ns.slice().sort((a,b)=>a-b),nth=q=>a.length?a[Math.ceil(q*a.length)-1]:null;return {sum:a.reduce((x,y)=>x+y,0),p50:nth(.5),p95:nth(.95),max:a.at(-1)??null};}
function summarize(rows,method){
 const paired=rows.filter(r=>r.status==='paired'),vs=paired.map(r=>r[method]),sum=f=>vs.reduce((n,v)=>n+f(v),0);
 const metrics=Object.fromEntries(Object.keys(vs[0]?.metrics??{}).map(k=>[k,sum(v=>v.metrics[k])]));
 const denom=rows.reduce((n,r)=>n+r.positive.filter(Boolean).length,0),mixed=paired.filter(r=>r.positive.includes(true)&&r.positive.includes(false));
 return {...metrics,denominator:denom,cases:rows.length,paired:paired.length,missingTargetsFromOutput:denom-(metrics.positive??0),negativeCases:rows.filter(r=>!r.positive.some(Boolean)).length,
  mixedCases:mixed.length,mixedNonTarget3:mixed.reduce((n,r)=>n+r[method].metrics.nonTarget3,0),mixedNonTarget10:mixed.reduce((n,r)=>n+r[method].metrics.nonTarget10,0),
  worstMRR:denom?metrics.worstReciprocal/denom:null,mrr:denom?metrics.reciprocal/denom:null,selected:sum(v=>v.selected),sampleBudget:64*rows.length,
  selectedPositive:metrics.selectedPositive,positiveUnselected:sum(v=>v.targets.filter(t=>t.positive&&!t.selected).length),unrankedUnknown:sum(v=>v.unrankedUnknown),
  omittedGroups:sum(v=>v.omittedGroups),omittedInGroups:sum(v=>v.omittedInGroups),truncated:vs.filter(v=>v.omittedGroups||v.omittedInGroups).length,
  unknownAnomaly:vs.filter(v=>v.unknown).length,exit2:vs.filter(v=>v.exit===2).length,promotions:sum(v=>v.allPromotions.length),
  wallMs:stats(vs.map(v=>v.ms)),rssKiB:stats(vs.map(v=>v.resources.maxRssKiB)),edgeWork:stats(vs.map(v=>v.resources.combinedEdges??v.resources.literalEdges)),
  replaySlots:stats(vs.map(v=>v.resources.replaySlots??0)),savedMemberIds:stats(vs.map(v=>v.resources.identityEntries??0)),
  indexBytes:stats(vs.map(v=>v.resources.indexBytes??0)),additionalReads:sum(v=>(v.resources.stageReads??0)-(v.resources.sharedReads??0))};
}
const byCapture={};
for(const name of ['primary','repeat']){
 const all=flat.filter(r=>r.set.endsWith('repeat')===(name==='repeat'));
 const history=all.filter(r=>r.horizon==='original'),prefix=all.filter(r=>r.horizon==='prefix'),full=all.filter(r=>r.horizon==='full');
 const scopes={history,prefix,full,developmentPrefix:prefix.filter(r=>r.split==='development'),developmentFull:full.filter(r=>r.split==='development'),
  heldoutPrefix:prefix.filter(r=>r.split==='held-out'),heldoutFull:full.filter(r=>r.split==='held-out'),
  recapturePrefix:prefix.filter(r=>r.split==='R8-recapture'),recaptureFull:full.filter(r=>r.split==='R8-recapture'),
  allAtPrefix:[...history,...prefix],allAtFull:[...history,...full]};
 byCapture[name]=Object.fromEntries(Object.entries(scopes).map(([key,rows])=>[key,Object.fromEntries(methods.map(m=>[m,summarize(rows,m)]))]));
}
const acquisition=await auditCaptures(cap,plan);
for(const c of acquisition.sets)for(const horizon of ['prefix','full'])assert.equal(sets.find(s=>s.name===c.name&&s.horizon===horizon).manifestSha256,c.manifestSha256);
const serialLatency=await json(join(runs,'serial-latency','results.json')),tests=await json(join(runs,'qa-complete','results.json'));
const plainChecks=(await json(join(runs,'plain-check','results.json'))).map(({caseId,sameJSON,sameMarkdown})=>({caseId,sameJSON,sameMarkdown}));
const valid=['unpaired','selection','r4Prefix','r8Visible','internalR8','defaultChange','budget','anomaly','oracleMismatch'].every(k=>!issues[k].length);
const heldGain=Object.values(byCapture).every(s=>s.heldoutFull.r9.worstMRR>s.heldoutFull.r8.worstMRR||s.heldoutFull.r9.worstHit3>s.heldoutFull.r8.worstHit3||s.heldoutFull.r9.worstHit10>s.heldoutFull.r8.worstHit10);
const incremental=valid&&heldGain&&!issues.r8HitLoss.length&&!issues.extraReviewR8.some(r=>r.horizon!=='prefix');
const replacement=incremental&&!issues.r4HitLoss.length&&!issues.extraReviewR4.length;
const compat=await json(join(runs,'flag-compat','results.json'));
const horizonChanges=[];
for(const name of ['r9-primary','r9-repeat']){
 const short=sets.find(s=>s.name===name&&s.horizon==='prefix'),long=sets.find(s=>s.name===name&&s.horizon==='full');
 const historical=sets.find(s=>s.name===name.replace('r9','r8')&&s.horizon==='original');
 for(const row of short.rows){
  const end=long.rows.find(r=>r.id===row.id),entry={set:name,id:row.id,deltas:{}};
  if(row.status!=='paired'||end?.status!=='paired'){entry.status='unpaired';horizonChanges.push(entry);continue;}
  for(const m of methods){
   const a=row[m].metrics,b=end[m].metrics;
   entry.deltas[m]=Object.fromEntries(['hit3','hit10','worstHit3','worstHit10','worstReciprocal','selectedPositive','negativeCase3','negativeCase10','nonTarget3','nonTarget10'].map(k=>[k,b[k]-a[k]]));
   entry.deltas[m].targetRanks={prefix:row[m].targets.map(t=>t.rank),full:end[m].targets.map(t=>t.rank)};
  }
  if(row.source){const orig=historical.rows.find(r=>r.id===row.source);
   entry.originalR8={set:historical.name,id:orig.id,seriesSha256:orig.seriesSha256,recapturedPrefixSha256:row.seriesSha256,
    sameBytes:orig.seriesSha256===row.seriesSha256,oldRanks:orig.r8.targets.map(t=>t.rank),recapturedPrefixRanks:row.r8.targets.map(t=>t.rank)};}
  horizonChanges.push(entry);
 }
}
const matched=[];
for(const c of acquisition.sets)for(const pair of c.matched){
 const rows=sets.find(s=>s.name===c.name&&s.horizon==='full').rows,find=id=>rows.find(r=>r.id===id).r9.targets[0];
 const a=find(pair.fault),b=find(pair.normal);
 matched.push({set:c.name,...pair,faultRank:a.rank,normalRank:b.rank,faultCohorts:a.turnover?.cohorts.length??0,normalCohorts:b.turnover?.cohorts.length??0});
}
const report={refs,preregistration:'c84b968',decision:replacement?'met registered replacement gate':'retain R4; keep R9 isolated',gates:{valid,heldGain,incremental,replacement},issues,
 coverage:{comparisons:flat.length,paired:flat.filter(r=>r.status==='paired').length,cliInvocations:flat.filter(r=>r.status==='paired').length*methods.length,
  historical:flat.filter(r=>r.horizon==='original').length,historicalHeaps:flat.filter(r=>r.horizon==='original').reduce((n,r)=>n+r.heaps,0),
  newPhysicalHeaps:acquisition.pairedPhysical*2,newPairedHeaps:acquisition.pairedPhysical,independentDifferent:acquisition.differentByteHashes},
 byCapture,horizonChanges,matched,acquisition,serialLatency,tests,plainChecks,compat,sets};
await writeFile(join(out,'results.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
await writeFile(join(out,'comparison.md'),render(report),{flag:'wx'});
console.log(JSON.stringify({decision:report.decision,gates:report.gates,coverage:report.coverage,issues:Object.fromEntries(Object.entries(issues).map(([k,v])=>[k,v.length])),matched}));
