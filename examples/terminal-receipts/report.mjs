import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {json,independentOracle} from './score.mjs';
const [destination='examples/terminal-receipts',where='runs']=process.argv.slice(2),out=resolve(destination),raw=resolve(where);
await mkdir(out,{recursive:true});const home=resolve('examples/terminal-receipts'),versions={};
const refs={r4:'bf4010c',r14:'3a6990c',r15:'31b576e',r16:'7844673',preregistered:'3c64e41',bothWorkflows:'96f0176',scorer:'fcaba27',inputLock:'1611e53',boundary:'40d527a',guard:'1f9c879',cli:'e714a1b'};
for(const [k,v] of Object.entries(refs))versions[k]=execFileSync('git',['rev-parse',v],{encoding:'utf8',windowsHide:true}).trim();
versions.node=process.version;const locks=await json(join(home,'inputs.json')),sources={};
async function artifact(path){const b=await readFile(join(raw,path));sources[path]=sha(b);return JSON.parse(b);}
const bench=await artifact('bench/results.json'),abl=await artifact('final-ablation/results.json'),controls=await artifact('controls/results.json'),suite=await artifact('final-tests/results.json'),
  focus=await artifact('focused.json'),rows=[],history=[],capture=[],late=[];
const prev=await json('../memory-lab-aba-ownership/examples/aba-ownership/results.json');versions.previousNode=prev.versions.node;
const sum=(a,fn)=>a.reduce((v,x)=>v+fn(x),0);
function dist(a){if(!a.length)return null;const sorted=[...a].sort((x,y)=>x-y),n=sorted.length;
  return {min:sorted[0],median:n%2?sorted[(n-1)/2]:(sorted[n/2-1]+sorted[n/2])/2,max:sorted.at(-1)};}
function record(m){
  const {argv,...result}=m;return result;
}
function view(m){return {metrics:m.metrics,order:m.order,rankingHash:m.rankingHash,ms:m.ms,peakKiB:m.peakKiB,proof:m.proof,expansion:m.expansion,result:m.source};}
for(const rep of ['a','b']){
  const scored=await artifact('scored-'+rep+'/results.json'),archived=await artifact('guard-history-'+rep+'/results.json');
  for(const h of archived.rows)history.push({rep,cohort:h.cohort,id:h.id,input:h.input,positive:h.positive,old:h.oldMetrics,oldRank:h.oldRank,oldSelection:h.oldSelection,
    same:h.same,now:record(h.next),archivedPaired:h.archivedPaired,twin:h.twin??null});
  for(const row of scored.rows){
    const x=bench.rows.find(v=>v.rep===rep&&v.id===row.id),primary=row.methods.r17,strict=x.methods.strict;
    assert.equal(x.input,row.input);assert.equal(x.methods.conditional.rankingHash,primary.rankingHash);assert.equal(strict.rankingHash,row.methods.r4.rankingHash);
    rows.push({rep,id:row.id,positive:row.positive,input:row.input,oracle:row.oracle,
      methods:{r4:record(row.methods.r4),r14:record(row.methods.r14),r15:record(row.methods.r15),r16:record(row.methods.r16),conditional:record(primary),strict:{...view(strict),targets:row.methods.r4.targets,selectionHash:strict.selectionHash,groups:row.methods.r4.groups,objects:row.methods.r4.objects,anomaly:row.methods.r4.anomaly}},
      cold:x.methods,without:{rank:row.without.rankingHash,proof:row.without.proof,scope:row.without.scope}});
  }
  for(const s of locks.windows.filter(x=>x.rep===rep&&x.flag==='on')){
    const pair={};for(const flag of ['off','on']){
      const p=locks.windows.find(x=>x.rep===rep&&x.flag===flag&&x.name===s.name),d=join(raw,p.set,p.name),c=await json(join(d,'capture.json')),o=await independentOracle(d,p.paths);
      pair[flag]={epoch:p.epoch,input:p.paths['series.json'],build:c.build,browser:c.browser.product,v8:c.browser.jsVersion,
        heapCount:c.cdp.byMethod['HeapProfiler.takeHeapSnapshot'].calls,heapBytes:c.heapBytes,cdp:c.cdp,cost:c.cost,memory:{sampleKiB:c.memory.sampledTotalKiB,processPeakKiB:c.memory.maxIndividualPeakKiB,monitoring:c.memory.monitoringCDP},
        captureMs:c.wallMs,processPeakKiB:c.nodePeakKiB,oracleDecodeBytes:o.oracleDecodeBytes,oracleDecodeRecords:o.oracleDecodeRecords,
        oracle:{audit:o.audit,post:o.post,presence:o.presence}};
    }
    assert.deepEqual(pair.on.oracle,pair.off.oracle);capture.push({rep,id:s.name,arms:pair});
  }
}
for(const r of abl.extra){const m=r.methods;late.push({rep:r.rep,id:r.family+'-late-export',positive:r.oracle.positive,input:r.files['series.json'],files:r.files,oracle:r.oracle,captureMs:r.captureMs,
  methods:{r4:record(m.r4),r14:record(m.r14),r15:record(m.r15),r16:record(m.r16),conditional:record(m.r17),strict:record(m.strict)}});}
function aggregate(group,method){
  const ms=group.map(x=>x.methods[method]),positive=sum(ms,m=>m.metrics.positive),rr=sum(ms,m=>m.metrics.rr),counts={},review={};
  for(const k of [1,3,10]){
    counts[k]=sum(ms,m=>m.metrics.hits[k]);
    review[k]={all:sum(ms,m=>m.metrics.review[k]),negative:sum(group.filter(x=>!x.positive.includes(true)),x=>x.methods[method].metrics.review[k]),
      mixed:sum(group.filter(x=>x.positive.includes(true)&&x.positive.includes(false)),x=>x.methods[method].metrics.review[k])};
  }
  const ex={};for(const key of Object.keys(ms[0].expansion))ex[key]=sum(ms,m=>m.expansion[key]);
  const reasons={};for(const m of ms)if(m.proof?.reason)reasons[m.proof.reason]=(reasons[m.proof.reason]??0)+1;
  return {windows:ms.length,positive,hits:counts,rr,mrr:positive?rr/positive:null,selected:sum(ms,m=>m.metrics.selected),review,expansion:ex,reasons,
    graph:dist(ms.filter(m=>m.proof).map(m=>m.proof.work.totalGraphWork)),incrementalGraph:dist(ms.filter(m=>m.proof).map(m=>m.proof.work.charged)),
    ms:dist(ms.map(m=>m.ms)),peakKiB:dist(ms.map(m=>m.peakKiB)),noQueue:ms.filter(m=>!m.order.length).length};
}
const methods=['r4','r14','r15','r16','strict','conditional'],summary={},cold={},acquisition={},past={};
for(const rep of ['a','b']){
  const local=rows.filter(r=>r.rep===rep),extra=late.filter(r=>r.rep===rep),old=history.filter(r=>r.rep===rep);
  summary[rep]={main:{},includingLaterExport:{}};for(const m of methods){summary[rep].main[m]=aggregate(local,m);summary[rep].includingLaterExport[m]=aggregate([...local,...extra],m);}
  past[rep]={windows:old.length,positive:sum(old,x=>x.old.positive),hit1:sum(old,x=>x.old.hit1),hit3:sum(old,x=>x.old.hit3),hit10:sum(old,x=>x.old.hit10),rr:sum(old,x=>x.old.rr),equal:old.filter(x=>x.same).length};
  cold[rep]={};for(const m of ['r4','strict','conditional'])cold[rep][m]={ms:dist(local.map(x=>x.cold[m].ms)),workerMs:dist(local.map(x=>x.cold[m].workerMs)),peakKiB:dist(local.map(x=>x.cold[m].peakKiB))};
  acquisition[rep]={};for(const flag of ['on','off']){
    const cs=capture.filter(x=>x.rep===rep).map(x=>x.arms[flag]);
    acquisition[rep][flag]={windows:cs.length,statements:sum(cs,x=>x.cdp.calls),requestBytes:sum(cs,x=>x.cdp.requestBytes),responseBytes:sum(cs,x=>x.cdp.responseBytes),
      eventsBytes:sum(cs,x=>x.cdp.eventBytes),receiptCalls:sum(cs,x=>x.cost.receipts?.calls??0),lockRows:sum(cs,x=>x.cost.receipts?.lockRows??0),
      receiptsRequestBytes:sum(cs,x=>x.cost.receipts?.requestBytes??0),receiptsResponseBytes:sum(cs,x=>x.cost.receipts?.responseBytes??0),
      receiptMs:dist(cs.map(x=>x.cost.receipts?.ms??0)),wallMs:dist(cs.map(x=>x.captureMs)),captureNodePeakKiB:dist(cs.map(x=>x.processPeakKiB)),
      browserProcessPeakKiB:dist(cs.map(x=>x.memory.processPeakKiB)),writtenHeapBytes:sum(cs,x=>x.heapBytes),heaps:sum(cs,x=>x.heapCount)};
  }
}
const strictLimits=rows.every(r=>['strict','conditional'].every(k=>r.methods[k].proof.work.totalGraphWork<=200000&&r.methods[k].proof.work.charged<=12000)&&r.methods.conditional.groups<=16&&r.methods.conditional.objects<=64&&r.methods.conditional.largestGroup<=8);
const ioEqual=bench.io.every(x=>['strict','conditional'].every(m=>['heapReads','heapBytes','heapParses','decodedNodes','decodedEdges'].every(v=>x.methods[m][v]===x.methods.r4[v])));
const checks={allFrozen:locks.windows.length===80,produced:rows.length===40&&late.length===4,sourceIntegrity:controls.defaults.length===6&&controls.cliGuards.length===4,
  primarySameWithout:rows.every(r=>r.without.rank===r.methods.r4.rankingHash),strictMatchesR4:rows.every(r=>r.methods.strict.rankingHash===r.methods.r4.rankingHash)&&late.every(r=>r.methods.strict.rankingHash===r.methods.r4.rankingHash),
  sameCandidates:rows.every(r=>r.methods.r4.selectionHash===r.methods.conditional.selectionHash&&r.methods.r4.selectionHash===r.cold.strict.selectionHash),
  allHistorical:history.length===84&&history.every(r=>r.same),allTiesConservative:rows.every(r=>r.methods.conditional.targets.every(t=>!t.tie||t.tie[0]<=t.tie[1])),
  identicalLifetimeCounterexample:controls.twins.length===4&&controls.twins.every(x=>x.same&&x.candidateMetrics.review[1]===1&&x.strictMetrics.review[1]===0),
  realIndependentExport:late.every(x=>x.oracle.audit.exportedAfterFollowup&&x.methods.conditional.metrics.review[1]===1&&x.methods.strict.proof.reason==='future-use-through-same-store-unresolved'),
  finalAblations:abl.rows.length===52&&abl.rows.every(x=>x.kind==='field-order'?x.added===x.oracleWrapper:x.kind==='duplicate-stage-path'?x.reportedStatus==='unknown':x.status==='produced'&&x.sameRanks&&x.added===null),
  strictLimits,actualCommonReads:ioEqual,actualCollectorNoDecode:controls.captureIO.every(x=>x.reads.heapReads===0&&x.reads.heapParses===0),tests:focus.fail===0&&suite.full.fail===2};
const document={schema:'memory-lab-scoped-terminal/1',versions,adopted:false,
  decision:'Reject generic prioritization. The same public terminal completion, exclusive Web Lock and literal heap path allow a legitimate future export through the very same store. A diagnostic can report completed scoped use. Accepted default and guarded ordering remain R4.',
  historicalMethods:'Archived R4, R14 and R15 and original R16 strict ran on the same new bytes. Full R17 guarded history used existing R16 frozen ordinary inputs. Historical paired R14/R15 retained separate original references. New single-arm windows have no pair.',
  checks,sources,inputLockSha256:sha(await readFile(join(home,'inputs.json'))),r16ReportSha256:locks.r16,plan:await json(join(home,'plan.json')),additionalPlan:await json(join(home,'scope-limit.json')),
  versionsAtScoring:'Primary conditional scores were recorded at 1611e53. After the boundary rejection all 40 ranks were rerun by a new CLI process at the explicit diagnostic entry and checked for equality. The strict entry has its own measured process. Final sidecar ablations and all historical ordinary windows were rerun.',
  summary,cold,acquisition,past,suite:{full:suite.full,focused:focus,previous:suite.previous},rows,late,history,capture,ablations:abl.rows,controls,ioAudit:bench.io,
  limitations:['Controlled caller supplies chronology, root and honest automation observations. Hashes bind bytes without authenticating an arbitrary producer.',
    'Lock snapshots bound observed clients in one origin and workspace. A cooperative lock cannot revoke every observer that may read an ordinary JavaScript store later.',
    'Literal data slots, direct incoming competitors and the exact native receiver were checked at named instants. Other uses between or after checkpoints are unresolved.',
    'Common R4 full census, parsing and graph validation are included in elapsed/RSS and the separate physical I/O audit. The 200,000 limit covers shared path work plus incremental graph operations, not ordinary cold census work.',
    'Dedicated processes use the normal OS file cache. Browser memory is a sampled live total or an individual high-water mark. External grading alone decodes a followup to verify object survival.']};
await save(join(out,'results.json'),document);
const fmt=n=>n==null?'—':String(Number(n.toFixed(3))),metric=m=>[1,3,10].map(k=>m.metrics.hits[k]).join('/')+' · '+fmt(m.metrics.positive?m.metrics.rr/m.metrics.positive:null),
  review=m=>[1,3,10].map(k=>m.metrics.review[k]).join('/'),key=r=>[r.rep,r.id].join('/'),lines=['# R17 逐案对照','','每格给出 Hit@1/3/10 的命中数和未命中计零的保守 MRR。正目标数在同一行列出。额外导出单列且计入包含它的合计。','',
  '| 批/用例 | 正目标 | R4 | R14 | R15 | R16 | R17 保守 | R17 作用域诊断 | 非目标 @1/3/10 保守 → 诊断 | 诊断结论 |','|---|---:|---|---|---|---|---|---|---|---|'];
for(const r of [...rows,...late]){const m=r.methods;lines.push('| '+[key(r),r.positive.filter(Boolean).length,...methods.map(k=>metric(m[k])),review(m.strict)+' → '+review(m.conditional),m.conditional.proof.reason??'verified-scoped-path'].join(' | ')+' |');}
lines.push('','## 展开和冷开销','','原路径是供展开的普通候选路径。新增非目标路径包括已释放对象的原工作路径和歧义时的竞争边。审计总数计入所有不同见证路径和每条未提权决定。机器报告另列重复检查点和需人工追查的未决说明。冷运行字段为毫秒 / worker 峰值 MiB。','',
 '| 批/用例 | 原非目标路径 | 新非目标路径 | 全部新增展开 保守/诊断 | 图工作 保守/诊断 | 冷进程 R4、保守、诊断 |','|---|---:|---:|---:|---:|---|');
for(const r of [...rows,...late]){const m=r.methods,s=m.strict,c=m.conditional;lines.push('| '+[key(r),m.r4.literalNonTarget,c.expansion.nonTargetEvidencePaths,
  s.expansion.totalIncludingAllAudit+'/'+c.expansion.totalIncludingAllAudit,s.proof.work.totalGraphWork+'/'+c.proof.work.totalGraphWork,
  ['r4','strict','conditional'].map(k=>{const x=r.cold?.[k]??m[k];return x.ms+'/'+fmt(x.peakKiB/1024);}).join('，')].join(' | ')+' |');}
lines.push('','## 历史普通窗口','','| 批/来源/用例 | 正目标 | R4 Hit@1/3/10 | 最终 R17 Hit@1/3/10 · MRR | 排序与候选摘要相同 |','|---|---:|---|---|---|');
for(const h of history)lines.push('| '+[[h.rep,h.cohort,h.id].join('/'),h.old.positive,[h.old.hit1,h.old.hit3,h.old.hit10].join('/'),metric(h.now),h.same].join(' | ')+' |');
lines.push('','## 回执消融','','每种变体在两种机制和两批采集中各运行一次。物理阶段路径重复时，在开始排序前返回 unknown。','',
  '| 变体 | 运行 | 完整排序与 R4 相同 | 仍有作用域命中 | 原因 |','|---|---:|---:|---:|---|');
for(const kind of new Set(abl.rows.map(x=>x.kind))){const items=abl.rows.filter(x=>x.kind===kind);
  lines.push('| '+[kind,items.length,items.filter(x=>x.sameRanks).length,items.filter(x=>x.added!=null).length,[...new Set(items.map(x=>x.reason??'有效的等价回执'))].join('，')].join(' | ')+' |');}
await writeFile(join(out,'case-results.md'),lines.join('\n')+'\n',{flag:'wx'});console.log(JSON.stringify({checks,main:summary.a.main.conditional.hits,late:late.length,past,adopted:false}));
