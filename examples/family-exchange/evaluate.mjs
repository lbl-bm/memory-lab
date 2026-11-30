import assert from 'node:assert/strict';
import {mkdir,readFile,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {json,legacy,invoke,summarize,delta,newOracle} from './grade.mjs';
const [outArg='runs/scored',newBase='runs',newManifest='examples/family-exchange/inputs.json',scope='all']=process.argv.slice(2);
const out=resolve(outArg),lock=await json(newManifest),oldLock=await json(join(legacy,'examples/active-drain/inputs.json')),oldResults=await json(join(legacy,'examples/active-drain/results.json')),plan=await json('examples/family-exchange/plan.json');
const all=[...oldLock.rows.map(w=>({...w,set:'r19',id:w.name,base:join(legacy,'runs')})),...lock.rows.map(w=>({...w,set:'new',id:w.kind,base:resolve(newBase)}))].filter(w=>scope==='all'||w.set===scope);
await mkdir(out,{recursive:true});const rows=[];
for(const [i,w] of all.entries()){
 const dir=join(w.base,w.rep,w.id),folder=join(out,w.set,w.rep,w.id);await mkdir(folder,{recursive:true});
 try{const prev=await json(join(folder,'score.json'));assert.equal(prev.pair,w.files['pair.json']);rows.push(prev);continue;}catch(e){if(e.code!=='ENOENT')throw e;}
 for(const [name,digest] of Object.entries(w.files))assert.equal(sha(await readFile(join(dir,name))),digest);
 const past=w.set==='r19'?oldResults.cases.find(q=>q.rep===w.rep&&q.case===w.id):null;
 const oracle=past?{focus:past.localGradingIds.focus,peer:past.localGradingIds.peer,physical:past.truth.physical,
   qualified:past.truth.qualified?[past.localGradingIds.focus]:[],anomaly:past.truth.anomaly?[past.localGradingIds.focus]:[],victims:[]}:await newOracle(dir,w,plan.cases[w.kind]);
 const methods={},names=['r4','r19','fixed','exchange'],start=i%4;
 for(const method of [...names.slice(start),...names.slice(0,start)])methods[method]=summarize(await invoke(method,join(dir,'usual/series.json'),join(dir,'pair.json'),join(folder,method)),oracle);
 let change=null;if(names.every(k=>methods[k].status==='produced')){
  change=delta(methods.fixed,methods.exchange,oracle);
  if(past)for(const [k,o] of [['r4','r4'],['r19','active']])assert.equal(methods[k].rankHash,past.outputs[o].rankingHash);
 }
 const acquisition={};for(const arm of ['usual','reference']){
   const c=await json(join(dir,arm,'capture.json'));acquisition[arm]={wallMs:c.wallMs,heapBytes:c.heapBytes,physicalHeaps:c.heapCost?.byMethod['HeapProfiler.takeHeapSnapshot'].calls??0,
     savedHeaps:c.heapCount,localCalls:c.localCost.calls,localRows:c.localCost.responseRows,localWireBytes:c.localCost.requestBytes+c.localCost.responseBytes+c.localCost.eventBytes,
     independentPages:c.independentAuditPages,collectorPeakKiB:c.nodePeakKiB,browserIndividualPeakKiB:c.browser.maxIndividualPeakKiB};}
 const row={set:w.set,rep:w.rep,id:w.id,kind:w.kind,oracle,pair:w.files['pair.json'],series:w.files['usual/series.json'],acquisition,methods,change,
   pairWallMs:(await stat(join(dir,'pair.json'))).mtimeMs-(await stat(join(dir,'evaluation-only.json'))).birthtimeMs};
 await save(join(folder,'score.json'),row);rows.push(row);console.log(w.set,w.rep,w.id,methods.exchange.evidence?.reason??methods.exchange.evidence?.finalStatus,methods.exchange.exchange?.reason,change?.displaced.filter(x=>x.trueAnomaly).map(x=>x.oldObject.rank)??[],methods.exchange.work?.totalGraphWork);
}
await save(join(out,scope==='all'?'scores.json':scope+'.json'),rows);
if(rows.some(r=>!r.change))process.exitCode=1;
