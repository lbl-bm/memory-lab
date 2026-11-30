import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {sha} from '../paired-lifecycle/collect.mjs';
import {objectTier} from '../active-drain/cli-score.mjs';
import {archivedR4,legacy,json,hash,newOracle} from './grade.mjs';

const [reportArg='examples/family-exchange',rawArg='runs',receiptArg]=process.argv.slice(2);
const home=resolve(reportArg),raw=resolve(rawArg),report=await json(join(home,'results.json'));
const files=async file=>sha(await readFile(file));
const sorted=ids=>[...ids].sort((a,b)=>a-b);
const oldInputs=await json('examples/active-drain/inputs.json');
const inputs=await json('examples/family-exchange/inputs.json'),plan=await json('examples/family-exchange/plan.json');
assert.equal(await files('examples/family-exchange/inputs.json'),report.inputs.newLock);
assert.equal(await files('examples/active-drain/inputs.json'),report.inputs.r19Lock);
assert.equal(await files('examples/family-exchange/plan.json'),inputs.plan);
const counters={inputFiles:0,pairedRuns:0,primaryCli:0,historyWindows:0,historyHeapOccurrences:0,
  distinctHistoryHeapPaths:0,changedCases:0,checkedSeatChanges:0,rankedTrueVictims:[],regradedNewPairs:0};
const sourceMap=new Map();
for(const [lock,set,directory] of [[oldInputs,'r19',join(legacy,'runs')],[inputs,'new',raw]]){
  for(const row of lock.rows){
    const name=row.name??row.kind,folder=join(directory,row.rep,name);
    for(const [p,digest] of Object.entries(row.files)){
      assert.equal(await files(join(folder,p)),digest);counters.inputFiles++;
    }
    const series=row.files['usual/series.json'],pair=row.files['pair.json'];
    sourceMap.set([set,row.rep,name].join('/'),{folder,row,series,pair});counters.pairedRuns++;
  }
}
function score(ids,tiers,targets){
  const ordered=targets.map(id=>{
    const i=ids.indexOf(id);if(i<0)return {id,rank:null,tie:null};
    let a=i,b=i;while(a>0&&tiers[a-1]===tiers[i])a--;while(b+1<tiers.length&&tiers[b+1]===tiers[i])b++;
    return {id,rank:i+1,tie:[a+1,b+1]};
  });
  const rr=ordered.reduce((s,t)=>s+(t.tie?1/t.tie[1]:0),0);
  return {ordered,rr,hits:[1,3,10].map(k=>ordered.filter(x=>x.tie&&x.tie[1]<=k).length)};
}
function verifyScore(metric,ids,tiers,targets){
  const independent=score(ids,tiers,targets);
  assert.equal(metric.n,targets.length);assert.deepEqual(metric.targets,independent.ordered);
  assert.deepEqual(metric.hits,independent.hits);assert.equal(metric.rr,independent.rr);
  assert.equal(metric.mrr,targets.length?independent.rr/targets.length:null);
}
const prof=r=>r.retentionRanking.ranked.map(x=>JSON.stringify(objectTier(x)));
const objectIds=r=>r.retentionRanking.ranked.map(x=>x.nodeId);
const select=r=>r.groups.flatMap(g=>g.instances.map(i=>i.nodeId));
for(const c of report.cases){
  const src=sourceMap.get([c.set,c.rep,c.id].join('/'));assert.ok(src);assert.equal(c.series,src.series);assert.equal(c.pair,src.pair);
  if(c.set==='new'){
    const oracle=await newOracle(src.folder,src.row,plan.cases[c.id]);
    for(const k of ['qualified','anomaly','stages','actualDelivery','sibling'])assert.deepEqual(oracle[k],c.oracle[k]);
    counters.regradedNewPairs++;
  }
  const decoded={};
  for(const [method,m] of Object.entries(c.methods)){
    const bytes=await readFile(m.file);assert.equal(sha(bytes),m.sha256);const r=JSON.parse(bytes);decoded[method]=r;
    const ordered=objectIds(r),selected=select(r);
    assert.equal(hash(r.retentionRanking),m.rankHash);assert.equal(hash(sorted(selected)),m.selectionHash);
    assert.equal(selected.length,new Set(selected).size);assert.ok(selected.length<=64&&r.groups.length<=16);
    assert.ok(r.groups.every(g=>g.instances.length<=8));verifyScore(m.objectScore,ordered,prof(r),c.oracle.anomaly);
    if(r.activeRelease){const leads=r.activeRelease.leads.map(x=>x.usualReceiver);verifyScore(m.actionScore,leads,leads.map(()=>1),c.oracle.qualified);}
    else assert.equal(m.actionScore,null);
    assert.ok(m.work.totalGraphWork<=report.bounds.totalGraph);counters.primaryCli++;
  }
  const f=decoded.fixed,e=decoded.exchange,old=select(f),now=select(e),entry=e.pairedEntry;
  assert.equal(f.pairedEntry.ordinaryPreprocessing.heapReads,entry.ordinaryPreprocessing.heapReads);
  const add=now.filter(id=>!old.includes(id)),drop=old.filter(id=>!now.includes(id));
  assert.deepEqual(sorted(add),sorted(c.change.added.map(t=>t.id)));assert.deepEqual(sorted(drop),sorted(c.change.displaced.map(t=>t.id)));
  for(const t of [...c.change.added,...c.change.displaced]){
    assert.deepEqual(t.oldObject,score(objectIds(f),prof(f),[t.id]).ordered[0]);assert.deepEqual(t.newObject,score(objectIds(e),prof(e),[t.id]).ordered[0]);
    assert.equal(t.trueAnomaly,c.oracle.anomaly.includes(t.id));counters.checkedSeatChanges++;
  }
  assert.equal(c.acquisition.reference.physicalHeaps,0);assert.equal(c.acquisition.usual.physicalHeaps,8);
  assert.equal(c.acquisition.usual.savedHeaps,6);
  if(!add.length){assert.deepEqual(old,now);assert.equal(drop.length,0);continue;}
  assert.equal(add.length,4);assert.equal(drop.length,4);assert.equal(now.length,64);assert.equal(old.length,64);
  const pre=entry.preselection,oldFamilies=f.groups.map(g=>g.familyKey),nextFamilies=e.groups.map(g=>g.familyKey);
  assert.ok(pre.matchedDelivery&&pre.existingIndexProbes>0&&pre.existingSuffixEdges>0);assert.ok(add.includes(pre.scopeReceiver));
  assert.ok(!drop.includes(pre.sibling));assert.deepEqual(oldFamilies.filter(k=>!nextFamilies.includes(k)),[entry.donor]);
  assert.deepEqual(nextFamilies.filter(k=>!oldFamilies.includes(k)),[entry.recipient]);assert.equal(entry.changes.length,8);
  assert.equal(entry.donor,f.groups.findLast(g=>g.instances.length===4&&g.instances.every(i=>![pre.scopeReceiver,pre.sibling].includes(i.nodeId))).familyKey);
  assert.ok(entry.exchangeCharged<=report.bounds.exchangeWork);counters.changedCases++;
  for(const item of c.change.displaced.filter(x=>x.trueAnomaly&&x.oldObject.tie))counters.rankedTrueVictims.push({rep:c.rep,id:item.id,tie:item.oldObject.tie});
}
assert.equal(counters.primaryCli,216);assert.equal(counters.pairedRuns,54);assert.equal(counters.inputFiles,918);
assert.equal(counters.changedCases,16);assert.equal(counters.checkedSeatChanges,128);
assert.equal(counters.rankedTrueVictims.length,2);assert.ok(counters.rankedTrueVictims.every(x=>x.tie[0]===15&&x.tie[1]===15));

const accepted=new Map();
function remember(input,rank,selection){
  if(!input||!rank||!selection)return;
  const options=accepted.get(input)??new Set();options.add(rank+'/'+selection);accepted.set(input,options);
}
for(const x of (await json('examples/paired-entry/results.json')).cases)remember(x.inputHashes?.series,x.methods.r4?.rankingHash,x.methods.r4?.selectionHash);
for(const x of (await json('examples/action-attribution/results.json')).rows)remember(x.seriesSha256,x.methods.r4.rankingHash,x.methods.r4.selectionHash);
for(const x of (await json('examples/observation-capability/results.json')).rows.filter(x=>x.set==='fresh'))remember(x.input.series,x.methods.r4.rankingHash,x.methods.r4.selectionHash);
for(const x of (await json('examples/batch-retention/results.json')).history)remember(x.input,x.oldRank,x.oldSelection);
for(const x of await json('../memory-lab-batch-retention/runs/scored/scores.json')){
  for(const [input,method] of [[x.input,x.outputs.series.r4],[x.extendedInput,x.outputs.extended.r4]])remember(input,method.rankingHash,method.selectionHash);
}
const historyHeaps=new Map();
for(const h of report.history){
  assert.equal(h.status,'produced');const b=await readFile(h.source);assert.equal(sha(b),h.input);
  const series=JSON.parse(b),heaps=[];
  for(const p of series.points){
    const path=resolve(dirname(h.source),p.path);
    if(!historyHeaps.has(path))historyHeaps.set(path,await files(path));
    heaps.push(historyHeaps.get(path));counters.historyHeapOccurrences++;
  }
  assert.equal(heaps.length,h.heapDigests.n);assert.equal(hash(heaps),h.heapDigests.sha256);
  const r=await json(h.cli),rk=hash(r.retentionRanking),sel=hash(sorted(select(r)));
  assert.ok(accepted.get(h.input)?.has(rk+'/'+sel),'archived hashes '+h.key);
  verifyScore(h.current,objectIds(r),prof(r),h.targets.map(t=>t.id));
  assert.equal(h.added.length+h.displaced.length,0);counters.historyWindows++;
}
counters.distinctHistoryHeapPaths=historyHeaps.size;assert.equal(counters.historyWindows,560);
for(const g of report.checks.invalid){
  const output=await json(g.file);assert.equal(output.activeRelease.status,'unknown');assert.equal(output.pairedEntry.added.length+output.pairedEntry.displaced.length,0);
}
for(const d of report.checks.defaults){assert.deepEqual(d.receipts[0],d.receipts[1]);assert.ok(d.receipts[0].absent);}
for(const d of report.oracleIsolation){assert.equal(d.inputFiles.length,12);assert.ok(d.proofBeforeAdmission&&d.sameRanking&&d.sameChanges&&d.sameGraphWork);}
assert.equal(report.serial.runs.length,24);
for(const t of report.serial.runs){
  const r=await json(t.file);assert.equal(r.resources.maxRssKiB,t.peakKiB);assert.equal(r.pairedEntry.work.totalGraphWork,t.work);
}
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim();
const sourceBlobs={};
for(const [rev,root] of [[report.accepted,archivedR4],[report.r19,legacy],[report.implementation,process.cwd()]]){
  const entries=git('ls-tree','-r',rev,'--','src').split('\n');
  for(const line of entries){
    const [spec,path]=line.split('\t'),id=spec.split(' ')[2];
    const bytes=await readFile(join(root,path));
    const blob=body=>createHash('sha1').update('blob '+body.length+'\0').update(body).digest('hex');
    if(blob(bytes)!==id)assert.equal(blob(Buffer.from(bytes.toString('utf8').replaceAll('\r\n','\n'))),id,path);
  }
  sourceBlobs[rev]=entries.length;
}
const fix=report.correctnessOnly;
const fixPaths=git('diff','--name-only',report.accepted+'..'+fix.commit).split('\n');
assert.deepEqual(fixPaths,['src/candidate-paths.mjs','test/fair-path-scheduling.test.mjs']);
for(const p of fixPaths)assert.equal(git('rev-parse',fix.commit+':'+p),git('rev-parse',fix.source+':'+p));
assert.deepEqual(report.checks.suite.full.failures.toSorted(),(await json(join(legacy,'examples/active-drain/results.json'))).tests.full.failures.toSorted());
const receipt={schema:'memory-lab-r20-verification/1',counters,sourceBlobs,correctnessOnly:fix.commit,focusTests:report.checks.suite.focused.pass,fullTests:report.checks.suite.full,
  invalid:report.checks.invalid.length,defaultByteComparisons:report.checks.defaults.length,withoutOracle:report.oracleIsolation.length,
  serialColdWorkers:report.serial.runs.length,artifacts:Object.fromEntries(await Promise.all(['results.json','case-results.md','seats.md'].map(async f=>[f,await files(join(home,f))])))};
if(receiptArg)await writeFile(receiptArg,JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
else assert.deepEqual(receipt,await json(join(home,'verification.json')));
console.log(JSON.stringify(counters));console.log('Verified frozen inputs, independent grades, seat changes, historic bytes, runtime sources and published files.');
