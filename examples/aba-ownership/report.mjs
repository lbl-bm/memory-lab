import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve,relative} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';

const [output='examples/aba-ownership',scoreArg='runs',prefix='final']=process.argv.slice(2);
const out=resolve(output),work=resolve(scoreArg),home=resolve('examples/aba-ownership');
await mkdir(out,{recursive:true});
const json=async f=>JSON.parse(await readFile(f));
const plan=await json(join(home,'plan.json'));
const gitRef=ref=>execFileSync('git',['rev-parse',ref],{encoding:'utf8',windowsHide:true}).trim();
const methods=['r4','r14','r15','strict','diagnostic'];
const versions={r4:plan.default,r14Final:plan.r14,r14Engine:gitRef('3a6990c'),r15Final:plan.base,
  design:gitRef('b5a163e'),chartInvestigation:gitRef('4bf27e2'),searchAndFixtures:gitRef('8a6312d'),immutableInputs:gitRef('b397355'),
  coldBudget:gitRef('20d8dd2'),strictCli:gitRef('2c2a5c2'),cliReport:gitRef('8030908'),node:process.version};
const rows=[],manifests={},sourceReports={};
function distribution(values){
  if(!values.length)return null;
  const v=[...values].sort((a,b)=>a-b);
  return {min:v[0],median:v.length%2?v[(v.length-1)/2]:(v[v.length/2-1]+v[v.length/2])/2,max:v.at(-1)};
}
function sum(rows,read){return rows.reduce((v,r)=>v+read(r),0);}
async function summarize(method,raw,dir,labels){
  if(!raw||raw.status!=='produced')return {status:raw?.status??'not-run',error:raw?.error??null};
  const children=await readdir(dir,{withFileTypes:true}),entries=children.filter(e=>e.isDirectory());
  assert.equal(entries.length,1,dir);
  const path=join(dir,entries[0].name,'candidates.json'),c=await json(path),kept=raw.proposed??raw;
  const positive=new Set(labels),candidates=c.groups.flatMap(g=>g.instances);
  const literal=candidates.filter(i=>i.path?.path||i.path?.witnessPath);
  const score={status:'produced',exit:raw.exit,reportStatus:c.status,rankStatus:c.retentionRanking.status,anomaly:raw.anomaly,scope:c.retentionRanking.scope,
    order:kept.order,selectionHash:raw.selectionHash,conservativeHash:raw.rankingHash,groups:raw.groups,objects:raw.objects,largestGroup:raw.perGroup,
    metrics:kept.metrics,targets:kept.targets.map(t=>({...t,baseReportedRank:t.rank,scoredWorstRank:t.tie?.[1]??null})),
    allCandidates:candidates.length,nonTargetCandidates:candidates.filter(i=>!positive.has(i.nodeId)).length,
    literalPaths:literal.length,nonTargetLiteralPaths:literal.filter(i=>!positive.has(i.nodeId)).length,
    workerMs:raw.workerMs,workerPeakKiB:raw.workerKiB,processMs:raw.ms,visitedLiteralEdges:raw.literalWork,
    localResult:relative(resolve('.'),path).replaceAll('\\','/'),pair:raw.pair};
  if(raw.proof){
    score.reason=raw.proof.reason;score.proofStatus=raw.proof.status;
    score.work=raw.proof.work;score.expanded=raw.expanded;score.conservativeOrder=raw.order;
    score.witnesses=raw.proof.witnesses;score.challenger=raw.proof.challenger;
    score.retentionJudgment=raw.proof.decision;
  }
  return score;
}
function aggregate(windows,method){
  const active=windows.filter(r=>r.methods[method]?.status==='produced'),m=active.map(r=>r.methods[method]);
  const possible=sum(windows,r=>r.positive.filter(Boolean).length),positive=sum(m,x=>x.metrics.positive);
  const rr=sum(m,x=>x.metrics.rr),selected=sum(m,x=>x.metrics.selected),review={},hits={};
  for(const k of [1,3,10]){
    hits[k]=sum(m,x=>x.metrics['hit'+k]);
    review[k]={negative:sum(m.filter(x=>!x.metrics.positive),x=>x.metrics['review'+k]),
      mixed:sum(active.filter(r=>r.positive.includes(true)&&r.positive.includes(false)).map(r=>r.methods[method]),x=>x.metrics['review'+k]),
      all:sum(m,x=>x.metrics['review'+k])};
  }
  const reasons={},missStates={};for(const x of m){
    if(x.reason)reasons[x.reason]=(reasons[x.reason]??0)+1;
    for(const t of x.targets.filter(t=>t.positive&&!t.tie))missStates[t.state]=(missStates[t.state]??0)+1;
  }
  return {windows:windows.length,produced:m.length,notRunOrFailure:windows.length-m.length,allPositiveLabels:possible,scoredPositive:positive,selected,
    hits,rr,mrr:positive?rr/positive:null,review,missStates,reasons,anomalyUnknown:m.filter(x=>x.anomaly==='unknown').length,
    groups:distribution(m.map(x=>x.groups)),objects:distribution(m.map(x=>x.objects)),baseLiteralPaths:sum(m,x=>x.literalPaths),
    baseNonTargetLiteralPaths:sum(m,x=>x.nonTargetLiteralPaths),allCandidateObjects:sum(m,x=>x.allCandidates),
    expanded: m.some(x=>x.expanded)?Object.fromEntries(['positivePaths','nonTargetPaths','requiredUnknown','requiredAdditional','nonTargetWitnesses','missedSelection'].map(k=>[k,sum(m,x=>x.expanded[k])])):null,
    conditionalItems:m.some(x=>x.pair)?sum(m,x=>x.pair?.required??0):null,
    processMs:distribution(m.map(x=>x.processMs)),workerPeakKiB:distribution(m.map(x=>x.workerPeakKiB)),
    dedicatedProcessMs:distribution(active.filter(r=>r.dedicatedCost?.methods[method]).map(r=>r.dedicatedCost.methods[method].processMs)),
    dedicatedPeakKiB:distribution(active.filter(r=>r.dedicatedCost?.methods[method]).map(r=>r.dedicatedCost.methods[method].workerPeakKiB)),
    actualGraph:distribution(m.filter(x=>x.work).map(x=>x.work.totalGraphWork)),coldWithDecoder:distribution(m.filter(x=>x.work).map(x=>x.work.coldRecordCeiling))};
}
for(const rep of ['a','b']){
  const lock=await json(join(home,'frozen-'+rep+'.json'));manifests[rep]={sha256:lock.rawManifest,planSha256:lock.planSha256,cases:lock.rows.length};
  for(const cohort of ['new','old']){
    const folder=join(work,prefix+'-'+cohort+'-'+rep),rawBytes=await readFile(join(folder,'results.json'));
    sourceReports[cohort+'-'+rep]=sha(rawBytes);
    for(const row of JSON.parse(rawBytes).rows){
      const dir=join(folder,row.cohort+'-'+row.id);
      const labels=row.oracle.ids.filter((_,i)=>row.positive[i]);
      const item={rep,cohort:row.cohort,id:row.id,status:row.status,positive:row.positive,input:row.input,oracle:row.oracle,
        methods:{},sameR4Conservative:row.sameConservative,sameCandidateSet:row.sameCandidates,counterfactual:row.counterfactual??null};
      for(const name of ['r4','r14','r15'])item.methods[name]=await summarize(name,row.methods[name],join(dir,name),labels);
      item.methods.strict=await summarize('strict',row.coldAudit,join(dir,'r16-cold'),labels);
      item.methods.diagnostic=await summarize('diagnostic',row.methods.r16,join(dir,'r16'),labels);
      if(row.conditional)for(const m of ['r14','r15'])item.methods[m+'Paired']=await summarize(m,row.conditional[m],join(dir,m+'-paired'),labels);
      if(cohort==='new'){
        const rc=await json(join(work,'r16-'+rep,row.id,'receipt.json')),oracle=await json(join(work,'r16-'+rep,row.id,'oracle.json'));
        item.collection={build:rc.build,epochId:rc.epochId,browser:rc.browser.product,v8:rc.browser.jsVersion,wallMs:rc.wallMs,nodePeakKiB:rc.nodePeakKiB,
          browserLiveSampleKiB:rc.memory.sampledTotalKiB,browserMaxIndividualPeakKiB:rc.memory.maxIndividualPeakKiB,
          monitoringCDP:rc.memory.monitoringCDP,cdp:rc.cdp,oracle};
      }
      rows.push(item);
    }
  }
}
for(const rep of ['a','b']){
  const path=join(work,'r3-fill-'+rep),bytes=await readFile(join(path,'results.json')),supplement=JSON.parse(bytes);
  sourceReports['r3-fill-'+rep]=sha(bytes);assert.equal(supplement.rows.length,14);
  for(const row of supplement.rows){
    const item=rows.find(r=>r.rep===rep&&r.cohort==='r3'&&r.id===row.id);
    assert.equal(item.input.seriesSha256,row.input.seriesSha256);assert.deepEqual(item.positive,row.positive);
    const labels=row.oracle.ids.filter((_,i)=>row.positive[i]);
    for(const m of ['r14','r15'])item.methods[m]=await summarize(m,row.methods[m],join(path,'r3-'+row.id,m),labels);
  }
}
const legacyBytes=await readFile(resolve('../memory-lab-observation-capability/examples/observation-capability/results.json'));
const priorCapability=JSON.parse(legacyBytes).rows.filter(x=>x.set==='fresh'&&['S3','T1','F1','M1'].includes(x.id)).map(x=>({rep:x.rep,id:x.id,
  targets:x.methods.r15.targets.filter(t=>t.positive).map(t=>({id:t.id,tie:t.tie})),input:x.input.pair}));
assert.equal(priorCapability.length,8);sourceReports.priorR15Report=sha(legacyBytes);
const timedPath=join(work,'r16-isolated-cost','results.json'),costBytes=await readFile(timedPath),timed=JSON.parse(costBytes);
for(const cost of timed.rows){
  const item=rows.find(r=>r.cohort==='new'&&r.rep===cost.rep&&r.id===cost.id);assert.equal(cost.seriesHash,item.input.seriesSha256);
  item.dedicatedCost=cost;
  for(const m of ['r4','strict','diagnostic']){
    assert.equal(cost.methods[m].conservativeSha256,item.methods[m].conservativeHash);
    assert.deepEqual(cost.methods[m].added,item.methods[m].challenger?.added??[]);
  }
}
sourceReports.dedicatedCost=sha(costBytes);
const summary={};for(const rep of ['a','b']){
  summary[rep]={};
  for(const cohort of ['new','r3','development','r13','r14','r15','allHistoric','historicalPaired']){
    const selected=rows.filter(r=>r.rep===rep&&(cohort==='allHistoric'?r.cohort!=='new':cohort==='historicalPaired'?r.methods.r14Paired:r.cohort===cohort));
    summary[rep][cohort]=Object.fromEntries((cohort==='historicalPaired'?['r14Paired','r15Paired']:methods).map(m=>[m,aggregate(selected,m)]));
  }
}
const suite=await json(join(work,'r16-tests','results.json')),cli=await json(join(work,'r16-cli','results.json'));
const fresh=rows.filter(r=>r.cohort==='new'),hist=rows.filter(r=>r.cohort!=='new');
const checks={
  allCli:rows.every(r=>r.status==='produced'),sameCandidateSets:rows.every(r=>r.sameCandidateSet&&r.methods.r4.selectionHash===r.methods.strict.selectionHash),
  sameConservative:rows.every(r=>r.sameR4Conservative&&r.methods.r4.conservativeHash===r.methods.strict.conservativeHash),
  historicalRanks:hist.every(r=>JSON.stringify(r.methods.r4.order)===JSON.stringify(r.methods.strict.order)&&JSON.stringify(r.methods.r4.order)===JSON.stringify(r.methods.diagnostic.order)),
  bounds:rows.every(r=>['strict','diagnostic'].every(m=>{const x=r.methods[m];return x.groups<=16&&x.objects<=64&&x.largestGroup<=8&&x.work.totalGraphWork<=plan.budget.totalGraphUnits&&x.workerPeakKiB<=plan.budget.workerKiB&&x.workerMs<=plan.budget.workerMs;})),
  physicalColdBound:rows.every(r=>r.methods.strict.work.coldRecordCeiling<=plan.budget.totalGraphUnits),
  freshStrictAbstain:fresh.every(r=>r.methods.strict.reason==='cold-active-decoder-budget'&&r.methods.strict.work.activeBytes===0),
  eachSameByteTwin:fresh.filter(r=>r.counterfactual).every(r=>r.counterfactual.sameAlgorithmOutput),
  normalTwinReuse:fresh.filter(r=>r.id.endsWith('parked-twin')).every(r=>r.collection.oracle.audit.actualResume),
  allDefault:cli.rows.every(r=>r.sameExit&&r.sameJson&&r.sameMarkdown),
  unknownJudgment:rows.every(r=>r.methods.strict.anomaly==='unknown'&&r.methods.diagnostic.anomaly==='unknown')};
const evidence={newPositiveBoth:['a','b'].every(r=>summary[r].new.strict.hits[3]>summary[r].new.r4.hits[3]),
  diagnosticNewBoth:['a','b'].every(r=>summary[r].new.diagnostic.hits[3]>summary[r].new.r4.hits[3]),
  noNewDiagnosticNormalFront:['a','b'].every(r=>summary[r].new.diagnostic.review[3].all<=summary[r].new.r4.review[3].all),
  noNewDiagnosticNormalPaths:['a','b'].every(r=>summary[r].new.diagnostic.expanded.nonTargetPaths===0),
  lifetimeCollision:fresh.some(r=>r.counterfactual?.sameAlgorithmOutput&&r.counterfactual.proposed.review1>0)};
const receipt={schema:'memory-lab-ordinary-ownership/1',...(prefix==='final'?{}:{scorePrefix:prefix}),versions,budget:plan.budget,manifests,sourceReports,checks,adoptionGates:evidence,
  adopted:evidence.newPositiveBoth&&checks.historicalRanks&&evidence.noNewDiagnosticNormalFront&&evidence.noNewDiagnosticNormalPaths&&!evidence.lifetimeCollision,
  sample:{newWindows:fresh.length,historicalWindows:hist.length,counterfactuals:fresh.filter(x=>x.counterfactual).length,pairedWindows:rows.filter(x=>x.methods.r14Paired).length},
  costScope:'R4 ordinary census, parsing, final reverse index and source/size analysis are common preprocessing. The fixed graph budget meters R4 path search and incremental ABA work. Strict preflight also charges every physically decoded B node and edge. The diagnostic records that cost separately. CLI times include startup and worker, with the OS cache left intact. Timing is descriptive on a shared Windows machine.',
  normalization:'Unknown/omitted positives contribute zero reciprocal rank. Worst tie position controls all hits. Normal counts measure non-target objects at each queue depth. Expanded ABA lists all target, peer and normal witness paths; a separate required unknown is counted per window without a complete witness. Existing R4 literal paths and every selected object remain visible.',
  suite,cli,summary,priorCapability,rows};
await save(join(out,'results.json'),receipt);

const show=n=>n===null?'—':Number(n.toFixed(3)).toString();
const hit=x=>!x||x.status!=='produced'?'未运行':x.metrics.positive?[x.metrics.hit1,x.metrics.hit3,x.metrics.hit10].join('/')+' · '+show(x.metrics.rr/x.metrics.positive):'—';
const review=x=>[1,3,10].map(k=>x.metrics['review'+k]).join('/');
const speed=(r,m)=>{const x=r.dedicatedCost?.methods[m]??r.methods[m];return [x.processMs,show(x.workerPeakKiB/1024)].join('/');};
const lines=['# R16 逐案验收','','两次独立采集各有 14 个新窗口、6 个正目标。每批另重放 28 个历史窗口。相同字节的预期寿命反事实只校验可区分性，不加分母。详细的逐目标名次、同分区间、候选覆盖、采集调用与原始 CLI 文件均见同目录 results.json。','',
  '## 排名和审查','','每个排名单元格依次为 Hit@1 / Hit@3 / Hit@10 的命中数及保守 MRR。该行正目标数是三个命中率的共同分母。横线表示没有正目标。审查列给出严格模式与诊断模式在前三个固定预算 1 / 3 / 10 下的非目标条数。','',
  '| 批 | 队列 | 案例 | 正目标 | R4 | R14 普通 | R15 普通 | R16 严格 | 仅遍历诊断 | 非目标 严格 → 诊断 |','|---|---|---|---:|---|---|---|---|---|---|'];
for(const r of rows){const m=r.methods;lines.push('| '+[r.rep,r.cohort,r.id,r.positive.filter(Boolean).length,...methods.map(k=>hit(m[k])),review(m.strict)+' → '+review(m.diagnostic)].join(' | ')+' |');}
lines.push('','## 展开和冷运行','','已有路径列给出 R4、严格、诊断之中全部可见的非目标普通候选路径。新增列依次为新增的目标路径 / 非目标路径 / 未决说明。现有候选对象仍可全部展开。冷运行每格为独立 CLI 进程毫秒及 worker 峰值 MiB。新用例在评分完成后单独串行轮换运行，历史用例报告评分时的冷进程测量。图工作列含活动堆物理解码，R4 共同的基础普查另外计算。','',
  '| 批/队列/案例 | 已有非目标路径 R4/严格/诊断 | 新增 严格 → 诊断 | R4 ms/MiB | 严格 ms/MiB | 诊断 ms/MiB | 图工作 严格/诊断 |','|---|---|---|---:|---:|---:|---:|');
for(const r of rows){const m=r.methods,ex=x=>[x.expanded.positivePaths,x.expanded.nonTargetPaths,x.expanded.requiredUnknown].join('/');
  lines.push('| '+[[r.rep,r.cohort,r.id].join('/'),[m.r4,m.strict,m.diagnostic].map(x=>x.nonTargetLiteralPaths).join('/'),ex(m.strict)+' → '+ex(m.diagnostic),speed(r,'r4'),speed(r,'strict'),speed(r,'diagnostic'),m.strict.work.coldRecordCeiling+'/'+m.diagnostic.work.coldRecordCeiling].join(' | ')+' |');}
lines.push('','## 历史配对输入','','下列原配对额外使用历史参考和观测凭据。它们的普通臂也参加了上面的同字节比较。','',
  '| 批/队列/案例 | 正目标 | R14 配对 | R15 配对 | R14/R15 需看项 |','|---|---:|---|---|---:|');
for(const r of rows.filter(r=>r.methods.r14Paired)){const m=r.methods;lines.push('| '+[[r.rep,r.cohort,r.id].join('/'),r.positive.filter(Boolean).length,hit(m.r14Paired),hit(m.r15Paired),m.r14Paired.pair.required+'/'+m.r15Paired.pair.required].join(' | ')+' |');}
await writeFile(join(out,'case-results.md'),lines.join('\n')+'\n',{flag:'wx'});
console.log(JSON.stringify({sample:receipt.sample,checks,evidence,adopted:receipt.adopted}));
