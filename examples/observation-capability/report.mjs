import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';

const [destArg,rootArg='runs',checksArg='bounded-checks']=process.argv.slice(2),out=resolve(destArg),root=resolve(rootArg);
const json=async p=>JSON.parse(await readFile(p)),methods=['r4','r14','r15'];
const home=resolve('examples/observation-capability'),arch=await json('examples/action-attribution/results.json');
const r14File=resolve('../memory-lab-action-attribution/runs/accepted/final/results.json'),r14Sha=sha(await readFile(r14File));
assert.equal(r14Sha,'f74012c77d779827765bdca48763c412d3b90ea2c83030ddba7f432361fbb79d');
const sum=(xs,f)=>xs.reduce((n,x)=>n+(f(x)??0),0);
function dist(values){
  const v=values.filter(Number.isFinite).sort((a,b)=>a-b),n=v.length;
  return n?{n,min:v[0],median:(v[(n-1)>>1]+v[n>>1])/2,max:v.at(-1),sum:sum(v,x=>x)}:{n:0};
}
function aggregate(rows,method){
  const ms=rows.map(x=>x.methods[method]).filter(x=>x?.status==='produced');
  const metric=k=>sum(ms,m=>m.metrics[k]),positive=sum(rows,r=>r.positive.filter(Boolean).length),paired=ms.filter(m=>m.expanded?.available);
  return {cases:rows.length,produced:ms.length,positive,candidateRecall:metric('selectedPositive'),hit3:metric('worstHit3'),hit10:metric('worstHit10'),
    conservativeMRR:positive?metric('worstReciprocal')/positive:null,topNonTarget3:metric('nonTarget3'),topNonTarget10:metric('nonTarget10'),normal3:metric('negative3'),normal10:metric('negative10'),mixed3:metric('mixed3'),mixed10:metric('mixed10'),
    unknownPairs:ms.filter(m=>m.pairStatus==='unknown').length,pairedCases:paired.length,unknownReviewRows:sum(paired,m=>m.expanded.unknown),
    rawReview:sum(paired,m=>m.expanded.raw),requiredReview:sum(paired,m=>m.expanded.required),requiredPairRows:sum(paired,m=>m.expanded.pairs),requiredOther:sum(paired,m=>m.expanded.requiredNonTarget),
    groupBudget:dist(ms.map(m=>m.groups)),objectBudget:dist(ms.map(m=>m.objects)),groupObjectBudget:dist(ms.map(m=>m.perGroup)),
    graphUnits:dist(ms.map(m=>m.work?.totalGraphWork)),auditedGraphCeiling:dist(ms.map(m=>m.captureBudgetAudit?.ceiling)),writerOperationsCharged:dist(ms.map(m=>m.work?.writerOperations)),wallMs:dist(ms.map(m=>m.ms)),nodePeakKiB:dist(ms.map(m=>m.rssKiB))};
}
function resources(rows,arm){
  const observed=rows.map(r=>r.collection?.[arm]).filter(Boolean);
  const fields=['calls','responses','responseRows','requestBytes','responseBytes','listenerRows','events','eventBytes','enumerationRows'];
  const channel=k=>Object.fromEntries(fields.map(f=>[f,sum(observed,x=>x[k]?.[f])]));
  return {arms:observed.length,local:channel('local'),ordinaryHeap:channel('ordinaryHeap'),nativeLocal:sum(observed,x=>x.localNativeQueries),nativeHeap:sum(observed,x=>x.legacyNativeQueries),
    nativePreflightQueries:0,wallMs:dist(observed.map(x=>x.ms)),nodePeakKiB:dist(observed.map(x=>x.nodePeakKiB)),browserProcessPeakKiB:dist(observed.map(x=>x.browserProcessPeakKiB)),browserTreeSampleKiB:dist(observed.map(x=>x.sampledBrowserTreeKiB)),
    memoryMonitorCalls:sum(observed,x=>x.browserMeasurement?.calls),memoryMonitorResponseBytes:sum(observed,x=>x.browserMeasurement?.responseBytes),writerOperations:dist(observed.map(x=>x.writerWork?.writes)),writerOwners:dist(observed.map(x=>x.writerWork?.owners)),
    savedHeaps:sum(observed,x=>x.heaps),savedHeapBytes:sum(observed,x=>x.heapBytes)};
}
const doc={schema:'memory-lab-observer/1',versions:{default:'bf4010cbd2e2352be84d0b52c4109aa41fa093e5',r14:'4f66f2854d773695c628ec3578ca80e76fb4b5b0',r14Scorer:'3a6990cc61742f7e4538e1286660b02b4cd1f4a4',r15:'ccc25e15ce5efe8a80a080706e37a22d00348799',prereg:'6ffdd58',calibration:'7480b82'},r14Sha,
  plan:await json(join(home,'plan.json')),calibration:await json(join(home,'calibration.json')),fixedInvalid:await json(join(home,'inert.json')),
  optionControl:await json(join(home,'bounded-options.json')),capacityControl:await json(join(home,'limits.json')),results:{},costs:{},inputManifests:{},interference:[],rows:[],initial:[],
  defaultChecks:await json(join(root,checksArg,'defaults.json')),alteredEvidence:await json(join(root,checksArg,'guards.json')),suite:await json(join(root,checksArg,'suite.json')),previousSuite:arch.suites.full,
  earlierHistory:{source:'R14 verified results, retained as published; no new R15 execution implied.',singleWindows:arch.history.length},
  sequence:'The six select workflows were fixed before initial scoring. Initial acquisition encountered missing ordinary root IDs on the off/unreviewed arms. After scoring the first repaired inputs, a separate writer-accounting bound was added and all cases were collected twice again. The last two captures test repeatability on these known cases, not independent external validation of the revised implementation. No ranking weights or labels changed.',
  measurement:'UTF-8 JSON payload counts on the instrumented local and ordinary-heap CDP sessions, including emitted snapshot notifications separately. Business actions, Playwright control transport and protocol framing are outside these counters. Wall times include browser process launch and all recorded actions. Browser tree RSS is a sample; OS peaks are individual process peaks. Timing runs may overlap other local validation and are descriptive.',
  limits:['Trusted caller, closed reviewed source pairs, fresh main-frame context, mediated registrations and a certified native browser profile. Cannot authenticate a malicious issuer, cover a third-party page or infer whole-heap absence, registration continuity or abnormal lifetime.',
    'The stable getter and permanently inert object controls do not establish that a working registration switched out of and back into both debugger views. On this build the fixed invalid object and its real removal yielded identical lists and identical dispatch behavior.',
    'Each denied pair remains one required manual review. A missing typed receiver, Chart.js and unsupported writers stay outside conditional attribution. A stronger evidence gate can lose earlier rankings on the original bytes.']};
for(const rep of ['a','b']){
  const old=(await json(join(root,'bounded-old-'+rep,'results.json'))).rows,fresh=(await json(join(root,'bounded-score-'+rep,'results.json'))).rows;
  assert.equal(old.length,21);assert.equal(fresh.length,15);
  const initial=(await json(join(root,'accepted-score-'+rep,'results.json'))).rows;
  const recovery=await json(join(home,'frozen-'+rep+'.json'));
  doc.initial.push({rep,pairedCases:initial.length,firstFailures:recovery.cases.filter(c=>c.initialFailure).map(c=>({id:c.id,reason:c.initialFailure,armOrigins:Object.fromEntries(Object.entries(c.arms).map(([k,v])=>[k,v.origin]))})),
    resultHashes:initial.map(r=>({id:r.id,r14:r.methods.r14?.rankingHash,r15:r.methods.r15?.rankingHash})),quality:aggregate(initial,'r15')});
  const frozen=await json(join(root,'bounded-'+rep,'freeze.json'));
  assert.equal(frozen.planSha256,sha(await readFile(join(home,'plan.json'))));
  doc.inputManifests[rep]={path:'bounded-'+rep+'/freeze.json',sha256:sha(await readFile(join(root,'bounded-'+rep,'freeze.json'))),status:frozen.rows.map(r=>[r.id,r.status])};
  const sets={historical:old,recapturedRegression:fresh.filter(r=>r.category==='regression'),new:fresh.filter(r=>r.category==='new'),fresh};
  doc.costs[rep]=Object.fromEntries(['usual','reference','usual-off','reference-off'].map(a=>[a,resources(fresh,a)]));
  for(const r of fresh){
    assert.equal(r.input?.pair,frozen.rows.find(x=>x.id===r.id)?.pairSha256);
    const arms=[r.collection.usual,r.collection.reference],heap=r.collection.usual.ordinaryHeap;
    // A rejected pair can return before one reference receipt has been charged by the
    // ranker. Independently include costs already incurred by BOTH captures. Also
    // count every ordinary heap command/reply row here as a conservative ceiling.
    const observed={captureCalls:sum(arms,x=>x.local?.calls)+(heap?.calls??0),
      captureResponseRows:sum(arms,x=>x.local?.responseRows)+(heap?.responseRows??0),
      nativePreflightRows:sum(arms,x=>x.local?.enumerationRows),
      writerOperations:sum(arms,x=>x.writerWork?.writes),writerOwners:sum(arms,x=>x.writerWork?.owners)};
    for(const method of ['r14','r15']){
      const m=r.methods[method],w=m.work;
      if(!w)continue;
      const extra=Object.fromEntries(Object.entries(observed).map(([k,n])=>[k,Math.max(0,n-(w[k]??0))]));
      m.captureBudgetAudit={observed,extra,rankerTotal:w.totalGraphWork,ceiling:w.totalGraphWork+sum(Object.values(extra),x=>x)};
    }
    if(!r.collection?.['usual-off'])continue;
    for(const arm of ['usual','reference']){
      const on=r.collection[arm],off=r.collection[arm+'-off'];
      doc.interference.push({id:r.id,rep,arm,sameBusiness:JSON.stringify(on.business)===JSON.stringify(off.business),samePublic:JSON.stringify([on.pre,on.post,on.action])===JSON.stringify([off.pre,off.post,off.action]),
        onGetter:on.business?.reads,offGetter:off.business?.reads,onSibling:on.business?.background,offSibling:off.business?.background,onMs:on.ms,offMs:off.ms,
        onNativeLocal:on.localNativeQueries,offNativeLocal:off.localNativeQueries,onNativeOrdinary:on.legacyNativeQueries,offNativeOrdinary:off.legacyNativeQueries});
    }
  }
  doc.results[rep]=Object.fromEntries(Object.entries(sets).map(([k,rs])=>[k,Object.fromEntries(methods.map(m=>[m,aggregate(rs,m)]))]));
  doc.rows.push(...old,...fresh);
}
doc.checks={allProduced:doc.rows.every(r=>r.status==='produced'),allHistoricalFallback:doc.rows.filter(r=>r.set==='old').every(r=>r.sameAsR4),
  nineFirsts:doc.rows.filter(r=>r.category==='regression').every(r=>r.methods.r15.targets.filter(t=>t.positive).every(t=>t.tie?.[0]===1&&t.tie[1]===1)),
  heldOut:doc.rows.filter(r=>r.set==='fresh'&&r.category==='new').map(r=>({rep:r.rep,id:r.id,positive:r.positive,actual:r.methods.r15.targets.map(t=>t.tie),reason:r.methods.r15.pairReason})),
  sameNewRanksAs14:doc.rows.filter(r=>r.set==='fresh').every(r=>r.sameAsR14),allInterference:doc.interference.every(r=>r.sameBusiness&&r.samePublic&&r.offNativeLocal+r.offNativeOrdinary===0),
  noAmbientNative:doc.rows.filter(r=>r.id==='Q6').every(r=>Object.values(r.collection).every(v=>v.localNativeQueries+v.legacyNativeQueries===0)),
  budgets:doc.rows.filter(r=>r.set==='fresh').every(r=>{const m=r.methods.r15;return m.groups<=16&&m.objects<=64&&m.perGroup<=8&&m.captureBudgetAudit?.ceiling<=200000;}),
  guards:doc.alteredEvidence.every(x=>x.status==='unknown'&&x.reverted),single:doc.defaultChecks.every(x=>x.identical)};
await mkdir(out,{recursive:true});await save(join(out,'results.json'),doc);

const lines=['# Memory Lab R15 观测能力验收','',
  '默认基线为 R4。只有在全新受控页面中，能独立核对具体接收者登记的配对输入可使用 R14 归因。两次最终采集各有 15 组。历史原字节每批 21 组另计。每个正目标进入分母，未命中贡献零。','',
  '## 命中和审查','',
  '| 批 | 样本 | 方法 | 入选正例 / 全部 | Hit@3 | Hit@10 | 保守 MRR | Top3/10 非目标 | 原始 / 需审查 | 未决配对 / 可配对 |',
  '|---|---|---|---:|---:|---:|---:|---:|---:|---:|'];
for(const [rep,sets] of Object.entries(doc.results))for(const [set,g] of Object.entries(sets))for(const [m,v] of Object.entries(g))lines.push(
  '| '+[rep,set,m,v.candidateRecall+'/'+v.positive,v.hit3+'/'+v.positive,v.hit10+'/'+v.positive,v.conservativeMRR.toFixed(4),v.topNonTarget3+'/'+v.topNonTarget10,v.pairedCases?v.rawReview+' / '+v.requiredReview:'—',v.pairedCases?v.unknownPairs+'/'+v.pairedCases:'—'].join(' | ')+' |');
lines.push('','## 同字节逐案','',
  '目标列仅含正例，以最坏并列位置计分。× 表示未命中，— 表示该案例无正目标。每条未决配对保留一个人工审查项。非目标 Top3/10 及收据级精确成本亦保存在 results.json。','',
  '| 批 | 样本 | 案例 | 正例数 | R4 | R14 | R15 | R15 原始 / 审查 | 原因 |','|---|---|---|---:|---|---|---|---:|---|');
for(const r of doc.rows){const rank=m=>r.methods[m].targets.filter(t=>t.positive).map(t=>t.tie?.[1]??'×').join(', ')||'—',m=r.methods.r15;
  lines.push('| '+[r.rep,r.set,r.id,r.positive.filter(Boolean).length,...methods.map(rank),m.expanded.raw+'/'+m.expanded.required,m.pairReason??m.pairStatus].join(' | ')+' |');}
lines.push('','## 实际采集成本','',
  '| 批 | 臂 | 数量 | 局部 CDP 调用 / 响应行 / 请求字节 / 响应字节 | 常规堆 CDP 调用 / 响应行 / 请求字节 / 响应字节 | 原生监听器查询 局部 / 常规 | 时长中位数 ms | Node 峰值 KiB | 最大 Chromium 单进程峰值 KiB |',
  '|---|---|---:|---|---|---:|---:|---:|---:|');
for(const [rep,cost] of Object.entries(doc.costs))for(const [arm,v] of Object.entries(cost)){
  const show=c=>[c.calls,c.responseRows,c.requestBytes,c.responseBytes].join(' / ');
  lines.push('| '+[rep,arm,v.arms,show(v.local),show(v.ordinaryHeap),v.nativeLocal+'/'+v.nativeHeap,v.wallMs.median,v.nodePeakKiB.max,v.browserProcessPeakKiB.max].join(' | ')+' |');}
lines.push('','## 读数与范围','',
  '始终返回同一函数的对象，在两次查询后、点击前已有两次 getter 读取。关闭探针时，第一次读取来自真实点击。同节点普通函数在两种条件下均响应一次。永久不可调用对象和真实移除对照在两个查询中均只返回同节点函数，本机最终派发表现也相同。活跃登记在两种调试视图间消失后恢复的序列没有执行。','',
  '采集器限定全新单页面、固定脚本和惰性文档，阻止额外作者资源，在作者代码前安装弱键登记台账。台账同时覆盖 add/remove 和已审计的 onclick 写入。每次原生查询前按实际 DOM 句柄核对事件类型、捕获位与独立计数。对象登记、未支持选项或写入范围不明会使配对保持 unknown。相邻可观测作用域的查询仍计费。只有原字节的旧配对进入 R4 回退。','',
  '逐案 captureBudgetAudit 将提前回退前尚未计入排名器的参考臂成本补入审计，并将常规堆会话的全部命令和应答行纳入保守上界。默认普通堆产物字节、通知和墙钟独立报告。真实调用和响应指标覆盖受计量的两个采集 CDP 会话。Playwright 控制通道及协议帧开销未计入字节。采集墙钟包含启动和公开工作流。Chromium 内存列为各进程高水位的最大值。输入摘要、逐案 JSON 和命令可用于复核。','',
  '6 个选择控件工作流在首次评分前冻结。初次两批各有 3 个用例因关闭探针后缺少 #saved 堆 ID 而未完成，原始失败收据和已完成臂均保留。中间复核只补采缺失臂。首轮评分后增加了写入台账上限及计费，末次两批对已知样例重新独立采集，验证重复性。最终实现的全新外部留出仍待验证。','',
  'Chart.js、第三方页面、早于采集器的注册、交叉执行域及不受支持的写入来源不在能力证明范围。诊断仅描述受查作用域在检查点上的登记和强路径。未知项仍计入漏检与展开审查。','');
await writeFile(join(out,'comparison.md'),lines.join('\n'),{flag:'wx'});
console.log(Object.fromEntries(Object.entries(doc.checks).filter(([k])=>k!=='heldOut')),doc.suite.tests,doc.suite.fail);
