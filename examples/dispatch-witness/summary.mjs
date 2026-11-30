import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [frozen, held, reviewClusters, heldClusters, guards, historicGuards, outArg] = process.argv.slice(2);
if (!outArg) throw Error('Usage: node summary.mjs FROZEN_SCORES HOLDOUT_SCORES REVIEW_CLUSTERS HOLDOUT_CLUSTERS GUARDS HISTORICAL_GUARDS NEW_OUTPUT');
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const load=(dir,file='results.json')=>read(join(dir,file));
const out=resolve(outArg);
await mkdir(out);
const old=await load(frozen), fresh=await load(held);
assert.deepEqual(old.version,fresh.version);
const official=[await load(reviewClusters),await load(heldClusters)];
const hist=await read(new URL('../browser-witness/comparison.json',import.meta.url));
const sets=[...old.sets,...fresh.sets];
const version=official[0].version;
assert.equal(official[1].version,version);
const freshGuards=await load(guards,'guards.json'),oldGuards=await load(historicGuards,'guards.json');
const checked={...freshGuards,originalDefaults:oldGuards.defaults.map(({id,jsonWithoutRuntimeSha256,markdownSha256})=>({id,jsonWithoutRuntimeSha256,markdownSha256})),
  originalInvalid:oldGuards.rejected.map(r=>r.reason)};
const methods=['old','experiment'];
function metrics(rows,which){
  const pairs=rows.filter(r=>r.status==='paired');
  const targets=pairs.flatMap(r=>r[which].targets.filter((t,i)=>r.positive[i]));
  const positives=pairs.filter(r=>r.positive.some(Boolean));
  const negative=pairs.filter(r=>!r.positive.some(Boolean));
  const mixed=positives.flatMap(r=>r[which].targets.filter((t,i)=>!r.positive[i]));
  const sum=(items,fn)=>items.reduce((acc,x)=>acc+fn(x),0);
  const count=fn=>targets.filter(fn).length;
  const top=(t,k)=>Boolean(t.rank && t.rank<=k);
  const first=positives.map(r=>Math.min(...r[which].targets.flatMap((t,i)=>r.positive[i] && t.rank?[t.rank]:[])));
  return {paired:pairs.length,unpaired:rows.length-pairs.length,partialOutputs:pairs.filter(r=>r[which].reportStatus==='incomplete').length,
    positiveCases:positives.length,positiveTargets:targets.length,
    hit3:count(t=>top(t,3)),hit10:count(t=>top(t,10)),positiveSelected:count(t=>t.selected),
    positiveSupportedBack:count(t=>t.finalBack),positiveSupportedFollowup:count(t=>t.followup),
    positiveDispatchBack:count(t=>t.dispatchBack),positiveDispatchFollowup:count(t=>t.dispatchFollowup),
    dispatchBackObjects:sum(pairs,r=>r[which].dispatchBackObjects),dispatchFollowupObjects:sum(pairs,r=>r[which].dispatchFollowupObjects),
    mrr:targets.length?sum(targets,t=>t.rank?1/t.rank:0)/targets.length:null,
    conservativeMRR:targets.length?sum(targets,t=>t.tie?1/t.tie[1]:0)/targets.length:null,
    conservativeHit3:count(t=>t.tie && t.tie[1]<=3),conservativeHit10:count(t=>t.tie && t.tie[1]<=10),
    caseHit3:first.filter(r=>r<=3).length,caseHit10:first.filter(r=>r<=10).length,
    caseMRR:first.length?sum(first,r=>1/r)/first.length:null,
    negativeCases:negative.length,negativeReview3:sum(negative,r=>r[which].negativeReview3),negativeReview10:sum(negative,r=>r[which].negativeReview10),
    negativeWithLeads:negative.filter(r=>r[which].ranked>0).length,mixedNegativeLabels:mixed.length,
    mixedNegativeHit3:mixed.filter(t=>top(t,3)).length,mixedNegativeHit10:mixed.filter(t=>top(t,10)).length,
    selectedObjects:sum(pairs,r=>r[which].scope.inspectedInstanceCount),selectedGroups:sum(pairs,r=>r[which].scope.selectedGroupCount),
    omittedGroups:sum(pairs,r=>r[which].scope.omittedGroupCount),omittedInstancesInSelectedGroups:sum(pairs,r=>r[which].scope.omittedInstanceCountInSelectedGroups),
    ranked:sum(pairs,r=>r[which].ranked),unknownRows:sum(pairs,r=>r[which].unknownRows),
    unknownAnomalyCases:pairs.filter(r=>r[which].anomaly==='unknown').length,
    dispatchTruncations:sum(pairs,r=>r[which].truncatedCheckpoints.length),cliMs:sum(rows,r=>r[which]?.ms??0)};
}
const memlabSets=official.flatMap(run=>run.sets);
for(const s of sets){
  const live=memlabSets.find(v=>v.name===s.name);
  const archived=hist.groups.find(g=>g.manifestSha256===s.manifestSha256);
  if(live)assert.equal(live.manifestSha256,s.manifestSha256);
  else assert.equal(archived?.memlabVersion,version);
  const counter={cases:0,produced:0,noOutput:0,clusters:0,labels:0,endpoints:0,onTrace:0,unreadableEndpoint:0,undecodedMembership:0,ms:0};
  for(const r of s.rows){
    if (r.status==='paired') {
      r.caseMetrics={};
      for (const w of methods) {
        const m=metrics([r],w);
        const ranks=r[w].targets.filter((t,i)=>r.positive[i] && t.rank).map(t=>t.rank);
        r.caseMetrics[w]={firstCorrect:ranks.length?Math.min(...ranks):null,positiveTargets:m.positiveTargets,hit3:m.hit3,hit10:m.hit10,mrr:m.mrr};
      }
      const a=r.caseMetrics.old,b=r.caseMetrics.experiment;
      r.caseMetrics.change={hit3:b.hit3-a.hit3,hit10:b.hit10-a.hit10,mrr:a.mrr===null?null:b.mrr-a.mrr};
    }
    let m=live?.rows.find(v=>v.id===r.id);
    if(!m){const a=archived.cases.find(v=>v.id===r.id).memlab;
      m={run:a.run,exit:a.exit,ms:a.ms,clusters:a.clusters,targets:[{id:a.labelId,endpoint:a.endpoint,onTrace:a.onTrace}]};}
    r.memlab=m;counter.cases++;counter.ms+=m.ms??0;
    if(m.run!=='produced'){counter.noOutput++;continue;}
    counter.produced++;counter.clusters+=m.clusters;
    for(const [i,t] of m.targets.entries()){
      if(r.status==='paired')assert.equal(r.old.targets[i].id,t.id);
      if(!r.positive?.[i])continue;
      counter.labels++;
      if(t.endpoint==='present')counter.endpoints++;
      if(t.endpoint==='unreadable-output')counter.unreadableEndpoint++;
      if(t.onTrace===true)counter.onTrace++;
      if(t.onTrace==null)counter.undecodedMembership++;
    }
  }
  s.metrics=Object.fromEntries(methods.map(k=>[k,metrics(s.rows,k)]));
  s.memlab={version,source:live?'current local default run':'archived same-digest default run',...counter};
}
const each=(name,fn)=>sets.filter(s=>s.name.startsWith(name)).every(fn);
const gains=(r,i)=>r.old.targets[i].rank===null && r.experiment.targets[i].rank>=1 && r.experiment.targets[i].tie[1]<=3;
const gates={
  allPaired:sets.every(s=>s.rows.every(r=>r.status==='paired')),
  allPriorRankedObjectsAndSelectionPreserved:sets.every(s=>s.rows.every(r=>r.prefixPreserved && r.sameSelection)),
  frozenDevelopmentTargetReplicated:each('review-',s=>gains(s.rows.find(r=>r.id==='J01'),0)),
  newJqueryTargetsReplicated:each('dispatch-',s=>{const a=s.rows.find(r=>r.id==='H01'),b=s.rows.find(r=>r.id==='H02');return gains(a,0)&&gains(a,1)&&gains(b,1);}),
  frozenNegativeBurdenPreserved:sets.filter(s=>!s.name.startsWith('dispatch-')).every(s=>[3,10].every(k=>s.metrics.experiment['negativeReview'+k]<=s.metrics.old['negativeReview'+k])),
  heldoutNegativeBurdenPreserved:each('dispatch-',s=>[3,10].every(k=>s.metrics.experiment['negativeReview'+k]<=s.metrics.old['negativeReview'+k])),
};
const allRows=sets.flatMap(s=>s.rows);
const inputs={sets:sets.length,caseCaptures:allRows.length,snapshotFiles:allRows.reduce((n,r)=>n+r.snapshotFiles,0),
  frozenFiles:allRows.reduce((n,r)=>n+r.frozenFiles,0),paired:allRows.filter(r=>r.status==='paired').length};
const report={version:old.version,inputs,decision:Object.values(gates).every(Boolean)?'promotion-gate-met':'retain-R4',gates,
  units:'Object ranking. MRR includes zero for every unranked evaluable positive label. Controls use absolute numbers of normal objects an engineer would inspect. Independent captures have separate denominators.',
  memlabUnit:'Default cluster representative endpoints and membership on their observed trace. No object order is defined.',
  selection:{maxGroups:16,maxInstancesPerGroup:8,maxInstances:64},sets};
const fixed=x=>x===null?'—':x.toFixed(3);
const rank=t=>t.rank?String(t.rank)+(t.tie[0]!==t.tie[1]?' ['+t.tie.join('–')+']':''):'—';
const pair=(a,b)=>a===b?String(a):a+' → '+b;
const ratio=(a,b)=>a+'/'+b;
const md=['# R6 同字节对象对照','',
  '两个引擎分别启动实际 CLI。每个正标签计 1，未入榜的可评价目标计 0。复采独立列出。名次后的区间涵盖相同证据分数的对象，组内对象 ID 只决定显示顺序。','',
  '|采集|正标签|Hit@3，R4 → R6|Hit@10，R4 → R6|MRR，R4 → R6|负例数|负例前三，R4 → R6|负例前十，R4 → R6|',
  '|---|---:|---:|---:|---:|---:|---:|---:|'];
for(const s of sets){
  const a=s.metrics.old,b=s.metrics.experiment;
  md.push('|'+[s.name,b.positiveTargets,ratio(a.hit3,a.positiveTargets)+' → '+ratio(b.hit3,b.positiveTargets),ratio(a.hit10,a.positiveTargets)+' → '+ratio(b.hit10,b.positiveTargets),pair(fixed(a.mrr),fixed(b.mrr)),b.negativeCases,pair(a.negativeReview3,b.negativeReview3),pair(a.negativeReview10,b.negativeReview10)].join('|')+'|');
}
md.push('','## 覆盖、未知与运行','',
  '路径列逐阶段统计检测到的路径。特定登记和回调是否连续由逐阶段对象身份单独核对。候选仅覆盖筛入家族的末次关闭新增实例。组外对象总量未枚举。报告标记为 incomplete 时，其名次只对已抽样范围有效。耗时为各 CLI 子进程墙钟毫秒之和。','',
  '|采集|成对产出 / 标记 incomplete|正目标入选|正目标有路径，末次关闭 R4 → R6|正目标有路径，复查 R4 → R6|抽样对象|遗漏组 / 入选组内遗漏数|未知对象 R4 → R6|异常 unknown（两版）|耗时 ms，R4 → R6|',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for(const s of sets){const a=s.metrics.old,b=s.metrics.experiment;
  md.push('|'+[s.name,ratio(b.paired,s.rows.length)+' / '+b.partialOutputs,ratio(b.positiveSelected,b.positiveTargets),pair(a.positiveSupportedBack,b.positiveSupportedBack),pair(a.positiveSupportedFollowup,b.positiveSupportedFollowup),b.selectedObjects,b.omittedGroups+' / '+b.omittedInstancesInSelectedGroups,pair(a.unknownRows,b.unknownRows),ratio(b.unknownAnomalyCases,b.paired),pair(a.cliMs,b.cliMs)].join('|')+'|');}
md.push('','## 官方 MemLab 默认聚类','',
  'MemLab '+version+' 在同批快照的 baseline、target、followup 三点上产生代表路径。Memory Lab 使用 baseline、各次关闭及 followup。两者共享采集和对象身份。下表逐正目标统计代表端点和路径成员，均无可比较的对象名次。','',
  '|采集|产出 / 案例|聚类|可评分正标签|命中代表端点|进入代表路径|端点未知 / 路径成员未知|耗时 ms|','|---|---:|---:|---:|---:|---:|---:|---:|');
for(const s of sets){const m=s.memlab;md.push('|'+[s.name,ratio(m.produced,m.cases),m.clusters,m.labels,m.endpoints,m.onTrace,m.unreadableEndpoint+' / '+m.undecodedMembership,m.ms].join('|')+'|');}
md.push('','## 逐案、逐目标','',
  '每个正标签的分母为 1。末次关闭→复查使用 1 表示观测到应用回调路径，0 表示未得到该见证。案例有多个标签时逐个列出。审查数只在整案为负时给出，其他列中的“负”可为混合案例内的选择性释放对照。');
for(const s of sets){
  md.push('','### '+s.name,'','冻结 SHA-256 为 `'+s.manifestSha256+'`。','',
    '|案例 / 标签|目标|R4 名次|R6 名次|Δ Hit@3 / @10|R4 → R6 状态|R6 原因|R6 分派路径，关闭→复查|负例需审查，前三 / 前十 R4 → R6|MemLab 端点 / 在路径上|',
    '|---|---|---:|---:|---|---|---|---:|---|---|');
  for(const r of s.rows){
    if(r.status!=='paired'){md.push('|'+r.id+'|—|—|—|—|'+r.status+'|—|—|—|'+(r.memlab?.run??'—')+'|');continue;}
    for(const [i,t] of r.experiment.targets.entries()){
      const a=r.old.targets[i],m=r.memlab.targets?.[i],negative=!r.positive.some(Boolean);
      const review=negative && i===0?pair(r.old.negativeReview3+'/'+r.old.negativeReview10,r.experiment.negativeReview3+'/'+r.experiment.negativeReview10):'—';
      const endpoint=m?.endpoint==='present'?'是':m?.endpoint==='absent-from-output'?'否':'未知';
      const path=m?.onTrace===true?'是':m?.onTrace===false?'否':'未知';
      md.push('|'+[r.id+' / '+(i+1)+' (@'+t.id+')',r.positive[i]?'正':'负',rank(a),rank(t),r.positive[i]?[3,10].map(k=>Number(Boolean(t.rank && t.rank<=k))-Number(Boolean(a.rank && a.rank<=k))).join(' / '):'—',pair(a.state,t.state),t.reason??'—',Number(t.dispatchBack)+' → '+Number(t.dispatchFollowup),review,r.memlab.run==='produced'?endpoint+' / '+path:r.memlab.run].join('|')+'|');
    }
  }
}
md.push('','原始调用参数、未精简的报告和资源数据保存在本机 runs 中。机器可读对照含每例每个对象标签、命中分子分母、同分区间、阶段路径、预算、运行状态和耗时。[完整指标](results.json) 与 [保护性对照](guard-results.json)','');
await writeFile(join(out,'comparison.md'),md.join('\n'),{flag:'wx'});
await writeFile(join(out,'results.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
await writeFile(join(out,'guard-results.json'),JSON.stringify(checked,null,2)+'\n',{flag:'wx'});
console.log(report.decision,JSON.stringify(gates));
for(const s of sets)console.log(s.name,JSON.stringify(s.metrics.experiment),JSON.stringify(s.memlab));
