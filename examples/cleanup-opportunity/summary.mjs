import assert from 'node:assert/strict';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';

const [h34,h56,fresh,costDir,guardDir,outArg]=process.argv.slice(2);
if(!outArg)throw Error('Usage: summary.mjs HISTORY34 HISTORY56 FRESH COST_DIR GUARD_DIR NEW_OUTPUT');
const out=resolve(outArg);await mkdir(out);
const load=async (dir,file)=>JSON.parse(await readFile(join(dir,file),'utf8'));
const save=(f,x)=>writeFile(join(out,f),JSON.stringify(x,null,2)+'\n',{flag:'wx'});
const runs=await Promise.all([h34,h56,fresh].map(d=>load(d,'results.json')));
const cost=await load(costDir,'observer-cost.json'),guards=await load(guardDir,'guards.json');
for(const r of runs)assert.deepEqual(r.refs,runs[0].refs);
const sets=runs.flatMap(r=>r.sets),methods=['r4','r6','r7'];
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
function aggregate(rows,w){
  const good=rows.filter(r=>r.status==='paired');
  const events=good.map(r=>r[w]),neg=good.filter(r=>!r.positive.some(Boolean)),pos=good.filter(r=>r.positive.some(Boolean));
  const planned=sum(rows,r=>r.positive.filter(Boolean).length),targets=events.flatMap(v=>v.targets.filter(t=>t.positive)),n=targets.length;
  const s=k=>sum(events,v=>v.scores[k]);
  return {caseCaptures:rows.length,produced:events.length,unpaired:rows.length-events.length,partial:events.filter(v=>v.exit===2).length,
    plannedPositive:planned,positive:n,positiveCases:pos.length,hit3:s('hit3'),hit10:s('hit10'),worstHit3:s('worstHit3'),worstHit10:s('worstHit10'),
    mrr:n?s('rr')/n:null,worstMRR:n?s('worstRR')/n:null,firstCaseMRR:pos.length?sum(pos,r=>r[w].scores.first?1/r[w].scores.first:0)/pos.length:null,
    selectedPositive:targets.filter(t=>t.selected).length,backPathPositive:targets.filter(t=>t.observedBack).length,
    followPathPositive:targets.filter(t=>t.observedFollow).length,receiptPositive:targets.filter(t=>t.matchedRegistrations.length).length,
    negativeCases:neg.length,negative3:sum(neg,r=>r[w].scores.visible3),negative10:sum(neg,r=>r[w].scores.visible10),
    mixedNegativeLabels3:sum(pos,r=>r[w].scores.negativeTargets3),mixedNegativeLabels10:sum(pos,r=>r[w].scores.negativeTargets10),
    otherRowsInPositive3:sum(pos,r=>r[w].scores.nonTarget3),otherRowsInPositive10:sum(pos,r=>r[w].scores.nonTarget10),
    visibleAll:sum(events,v=>v.ranked),sampledObjects:sum(events,v=>v.sampled),omittedGroups:sum(events,v=>v.omittedGroups),omittedInGroups:sum(events,v=>v.omittedInGroups),
    unknownRows:sum(events,v=>v.unknownRows),unknownAnomalyCases:events.filter(v=>v.anomaly==='unknown').length,cliMs:sum(rows,r=>r[w]?.ms??0)};
}
const metrics=rows=>Object.fromEntries(methods.map(w=>[w,aggregate(rows,w)]));
const losses=[];
for(const set of sets){
  set.metrics=metrics(set.rows);
  if(set.scope==='new capture'){
    set.development=metrics(set.rows.filter(r=>r.split==='development'));
    set.holdout=metrics(set.rows.filter(r=>r.split==='holdout'));
  }
  for(const r of set.rows.filter(r=>r.status==='paired')){
    r.deltas={};
    for(const base of ['r4','r6']){
      const a=r[base].scores,b=r.r7.scores;
      r.deltas[base]={hit3:b.hit3-a.hit3,hit10:b.hit10-a.hit10,worstMRR:b.positive?(b.worstRR-a.worstRR)/b.positive:null,
        visible3:b.visible3-a.visible3,visible10:b.visible10-a.visible10};
    }
    for(const [i,t] of r.r6.targets.entries())if(t.positive && t.rank && t.rank<=10 && !(r.r7.targets[i].rank && r.r7.targets[i].rank<=10)){
      losses.push({set:set.name,case:r.id,label:t.id,rankR6:t.rank,rankR7:r.r7.targets[i].rank,reason:r.r7.cleanup?.reason});
    }
  }
}
const rows=sets.flatMap(s=>s.rows),hist=sets.filter(s=>s.scope.startsWith('unchanged')),recent=sets.filter(s=>s.scope==='new capture');
function retains(row,base){
  return row.status==='paired'&&row[base].targets.every((t,i)=>!t.positive||[3,10].every(k=>!t.rank||t.rank>k||row.r7.targets[i].rank && row.r7.targets[i].rank<=k));
}
const gates={allPaired:rows.every(r=>r.status==='paired'),sameSelection:rows.every(r=>r.sameSelection),
  originalByteR4Order:hist.every(s=>s.rows.every(r=>r.r4.orderedHash===r.r7.orderedHash && r.r7.cleanup?.reason==='missing-cleanup-evidence')),
  retainR4Positives:rows.every(r=>retains(r,'r4')),
  improveDifferentLifecycle:recent.every(s=>s.rows.filter(r=>r.split==='holdout'&&r.form==='stream').some(r=>r.r7.scores.worstRR>r.r4.scores.worstRR)),
  noExtraNormalObjectsVsR4:rows.filter(r=>!r.positive.some(Boolean)).every(r=>[3,10].every(k=>r.r7.scores['visible'+k]<=r.r4.scores['visible'+k])),
  noExtraNonTargetOnFreshPositives:recent.every(s=>s.rows.filter(r=>r.positive.some(Boolean)).every(r=>[3,10].every(k=>r.r7.scores['nonTarget'+k]<=r.r4.scores['nonTarget'+k]))),
  scopeAndRegistrationMatch:guards.registrationControls.every(c=>c.exact)&&recent.every(s=>s.metrics.r7.mixedNegativeLabels10===0),
  observerControlsMatch:cost.sets.every(s=>s.summary.survivalEqual===s.rows.length && s.summary.behaviorAndMembershipEqual===s.rows.length)};
const conditionalGate=Object.values(gates).every(Boolean),retainsAllR6=rows.every(r=>retains(r,'r6'));
const pooled=Object.fromEntries(['primary','repeat'].map(rep=>{
  const part=sets.filter(s=>rep==='repeat'?s.name.endsWith('repeat'):!s.name.endsWith('repeat')).flatMap(s=>s.rows);
  return [rep,metrics(part)];
}));
const report={refs:runs[0].refs,preregistration:'cd06d4f',decision:conditionalGate&&retainsAllR6?'unrestricted-gate-met':'retain-R4',
  conditionalGate,retainsAllR6,gates,inputs:{sets:sets.length,caseCaptures:rows.length,historical:hist.flatMap(s=>s.rows).length,new:recent.flatMap(s=>s.rows).length,
    heaps:sum(rows,r=>r.heaps),boundFiles:sum(rows,r=>r.boundFiles),observerPairs:sum(cost.sets,s=>s.rows.length)},
  unit:'Each independent positive receiver is one object label. Unranked evaluable labels score zero. Keep all original cases, members and R6-only misses. Equal-evidence worst-rank MRR is reported separately from display order. Expand nothing: all review counts are object rows.',
  pooledPerCapture:pooled,lostR6Targets:losses,observer:cost.sets.map(s=>({rep:s.rep,...s.summary})),sets};
const dec=v=>v===null?'—':v.toFixed(3);
const trip=(m,k)=>methods.map(w=>m[w][k]).join(' / ');
const ratio=(m,k)=>methods.map(w=>m[w][k]+'/'+m[w].positive).join(' / ');
const mrr=m=>methods.map(w=>dec(m[w].worstMRR)).join(' / ');
const md=['# R7 同字节对象对照','','表内三个数依次为 R4、R6、R7。正目标沿用首次挂载时的独立对象标签。可评分的未入榜标签计 0。每份采集有自己的分母。负例审查量按实际可见对象计数。','',
  '|采集|正标签|Hit@3|Hit@10|并列保守 MRR|负例数|负例前三|负例前十|','|---|---:|---|---|---|---:|---|---|'];
for(const s of sets){
  for(const [name,m] of [[s.name,s.metrics],...(s.holdout?[[s.name+' 仅留出',s.holdout]]:[])]){
    md.push('|'+[name,m.r7.positive,ratio(m,'hit3'),ratio(m,'hit10'),mrr(m),m.r7.negativeCases,trip(m,'negative3'),trip(m,'negative10')].join('|')+'|');
  }
}
md.push('','## 样本覆盖与开销','','选取上限为每组 8 个、每例 16 组和 64 个对象。省略组的对象总数未枚举。案例返回退出码 2 时，仅对已经抽查的对象评分。运行时为同一机器三次独立 CLI 的墙钟毫秒。','',
  '|采集|产出 / 总数|部分报告|正目标入选|复查路径覆盖 R4/R6/R7|R7 完成凭据目标|抽查对象|遗漏组 / 入选组遗漏对象|未知行 R4/R6/R7|耗时 ms R4/R6/R7|','|---|---:|---:|---:|---|---:|---:|---|---|---|');
for(const s of sets){const m=s.metrics;md.push('|'+[s.name,m.r7.produced+'/'+s.rows.length,m.r7.partial,m.r7.selectedPositive+'/'+m.r7.positive,trip(m,'followPathPositive'),m.r7.receiptPositive,m.r7.sampledObjects,m.r7.omittedGroups+' / '+m.r7.omittedInGroups,trip(m,'unknownRows'),trip(m,'cliMs')].join('|')+'|');}
md.push('','## 逐案、逐目标','','每个正标签分母为 1。名次后的区间是相同证据分数的组。审查一列列出 Top 3、Top 10 的实际可见对象数，含混合样例的存活兄弟。完整 JSON 同时报出各例中排在前列的非目标对象数、覆盖不足原因和原登记身份。');
const fmt=t=>t.rank?(t.tie[0]===t.tie[1]?String(t.rank):t.rank+' ['+t.tie.join('–')+']'):'—';
for(const s of sets){
  md.push('','### '+s.name,'','冻结摘要 `'+s.manifestSha256+'`。','',
    '|案例 / 对象|标签|R4|R6|R7|R7 目标状态|R7 清理证据|Top 3、10 可见对象数 R4 / R6 / R7|','|---|---|---:|---:|---:|---|---|---|');
  for(const r of s.rows){
    if(r.status!=='paired'){md.push('|'+r.id+'|—|—|—|—|'+r.status+'|—|—|');continue;}
    for(const [i,t] of r.r7.targets.entries()){
      const w=r.r7.cleanup;
      const why=t.matchedRegistrations.length?'record '+t.matchedRegistrations.map(v=>v.recordId).join(','):
        w.actions?.length?w.actions.map(a=>a.reason).join(','):w.reason;
      const other=w.matchedObjects && !t.matchedRegistrations.length?'该对象无匹配登记，其他对象有见证':why;
      md.push('|'+[r.id+' / @'+t.id,t.positive?'正':'负',fmt(r.r4.targets[i]),fmt(r.r6.targets[i]),fmt(t),t.status,other,i===0?methods.map(k=>r[k].scores.visible3+','+r[k].scores.visible10).join(' / '):'—'].join('|')+'|');
    }
  }
}
md.push('','## 取证成本','','下表为相同业务流程分别打开和关闭额外生命周期取证的独立采集。两边都保留通用堆分析和独立评分探针。此表不增加排序评估分母。','',
 '|采集|配对控制|对象逐阶段生存一致|响应及登记更替一致|额外 RPC|额外证据字节|取证代码计时 ms|采集总 ms 开 / 关|','|---|---:|---:|---:|---:|---:|---:|---|');
for(const s of cost.sets){const x=s.summary;md.push('|'+[s.rep,x.pairs,x.survivalEqual,x.behaviorAndMembershipEqual,x.rpc,x.sidecarBytes,x.activeMs.toFixed(1),x.onMs+' / '+x.offMs].join('|')+'|');}
md.push('','逐例真实调用、快照清单、阶段证据和未经摘要的输出保存在 Windows 本机。见 [机器可读评分](results.json)、[保护性对照](guards.json) 与 [取证成本](observer-cost.json)。','');
await save('results.json',report);await save('guards.json',guards);await save('observer-cost.json',cost);
await writeFile(join(out,'comparison.md'),md.join('\n'),{flag:'wx'});
console.log(report.decision,JSON.stringify({conditionalGate,retainsAllR6,gates,inputs:report.inputs}));
