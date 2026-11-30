import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {home,root,prior,json,save,refs,verifyFiles,call,oldFull,digest,score} from './tools.mjs';
import {audit} from './audit.mjs';
const [dest,rep,set,engineArg,rawArg='runs',mode='score',inputMode='locked']=process.argv.slice(2);
const out=resolve(dest),eng=resolve(engineArg),raw=resolve(rawArg);await mkdir(out);
const newSet=set==='new',src=newSet?raw:join(prior,'runs/r13-local'),base=join(src,(newSet?'r14-':'r13-')+rep);
const plans=newSet?home:join(prior,'examples/local-release'),plan=await json(join(plans,'plan.json'));
const frozen=await readFile(join(base,'freeze.json')),manifest=JSON.parse(frozen);
if(!newSet||inputMode==='locked')assert.deepEqual(manifest,await json(join(plans,'frozen-'+rep+'.json')));
else {
 assert.equal(inputMode,'recapture');assert.equal(manifest.planSha256,digest(await readFile(join(plans,'plan.json'))));
 assert.deepEqual(manifest.cases.map(c=>[c.id,c.positive]),plan.cases.map(c=>[c.id,c.positive]));
}
assert.deepEqual(await json(join(eng,'refs.json')),refs);
const previous=await json(join(prior,'examples/local-release/results.json')),rows=[];
function rawRows(p){
 if(!p)return null;
 if(p.status!=='compared')return [{key:'P0',kind:'pair',id:null,required:true,outcome:'unknown',reason:p.reason}];
 return [...p.transitions.map((t,i)=>({key:'T'+i,kind:'path',id:t.usualReceiver,required:true,outcome:t.reason||t.status==='unknown'?'unknown':'unadjudicated',reason:t.reason})),
   ...p.decisions.map((d,i)=>({key:'D'+i,kind:'receiver',id:d.usualReceiver,required:true,outcome:d.status==='unknown'?'unknown':'unadjudicated',reason:d.reason}))];
}
function workloads(records,ids){
 if(records===null)return null;
 const count=(a,kind)=>a.filter(v=>v.kind===kind).length,raw=records,required=records.filter(v=>v.required),other=a=>a.filter(v=>!ids.has(v.id)&&v.kind!=='pair');
 return {rawPaths:count(raw,'path'),rawReceivers:count(raw,'receiver'),rawOtherPaths:count(other(raw),'path'),rawOtherReceivers:count(other(raw),'receiver'),
   requiredPaths:count(required,'path'),requiredReceivers:count(required,'receiver'),requiredOtherPaths:count(other(required),'path'),requiredOtherReceivers:count(other(required),'receiver'),
   requiredPairs:count(required,'pair'),unknown:raw.filter(v=>v.outcome==='unknown').length,rawUnits:raw.length,requiredUnits:required.length,
   unassignedPaths:other(required).filter(v=>v.id==null&&v.kind==='path').length,
   distinctRequiredOtherObjects:new Set(other(required).map(v=>v.id).filter(id=>id!=null)).size};
}
for(const spec of plan.cases){
 if(mode==='timing' && !(newSet?['N1','N3','N5','N8']:['S3','F3']).includes(spec.id))continue;
 const dir=join(base,spec.id),work=join(out,spec.id),rec=manifest.cases.find(v=>v.id===spec.id);
 await mkdir(work);const row={rep,set,id:spec.id,positive:spec.positive,status:rec?.status??'missing-input',methods:{},comparability:{r11Full:!newSet&&spec.set==='known'}};rows.push(row);
 if(rec?.status!=='frozen')continue;
 try{
  const series=join(dir,'usual/series.json'),pair=join(dir,'pair.json');
  for(const arm of ['usual','reference']){
    await verifyFiles(join(dir,arm),rec.arms[arm].files);
    assert.equal(digest(await readFile(join(dir,arm,'capture.json'))),rec.arms[arm].receiptSha256);
  }
  row.pairSha256=digest(await readFile(pair));assert.equal(row.pairSha256,rec.pairSha256);row.seriesSha256=rec.arms.usual.files['series.json'];
  const full=row.comparability.r11Full?await oldFull(rep,spec.id):pair;row.comparability.r11DescriptorSha256=digest(await readFile(full));
  const calls={};for(const method of (rep==='a'?['r4','r11','r13','r14']:['r14','r13','r11','r4']))
    calls[method]=await call(eng,method,series,method==='r4'?null:method==='r11'?full:pair,join(work,method));
  const oracle=await json(join(dir,'usual/oracle.json')),refOracle=await json(join(dir,'reference/oracle.json'));
  assert.equal(oracle.labels.length,spec.positive.length);const positiveIds=new Set(oracle.labels.filter((_,i)=>spec.positive[i]));
  row.oracle={ids:oracle.labels,presence:oracle.presence,usualPublic:oracle.behavior,referencePublic:refOracle.behavior};
  for(const method of Object.keys(calls)){
    const c=calls[method],s=score(c,oracle.labels,spec.positive,oracle.presence);
    if(!c.report){row.methods[method]=s;continue;}
    const p=c.report.pairedWorkflow;
    const m={status:c.status,exit:c.exit,ms:c.ms,rssKiB:Math.max(c.report.resources.maxRssKiB,c.report.pairedResources?.maxRssKiB??0),ranked:s.order,
     selected:s.selected,selectionHash:s.selectionHash,rankingHash:s.rankingHash,markdownHash:s.markdownHash,evidenceHash:s.evidenceHash,targets:s.targets,metrics:s.metrics,anomaly:s.anomaly,
     pairStatus:p?.status??'unavailable',pairReason:p?.reason??null,groups:s.counts.selectedGroups,objects:s.selected.length,perGroup:Math.max(0,...c.report.groups.map(g=>g.instances.length)),
     work:c.report.pairedEntry?.work??null,added:c.report.pairedEntry?.added??[],displaced:c.report.pairedEntry?.displaced??[]};row.methods[method]=m;
    if(method!=='r14'){m.expanded=workloads(rawRows(p),positiveIds);m.records=rawRows(p);continue;}
    row.audit=await audit(dir,calls.r13.report?.pairedWorkflow,p,c.markdown);
    m.expanded=workloads(row.audit.records,positiveIds);m.records=row.audit.records;
    m.attribution=p?.actionAttribution??null;
  }
  const prev=previous.cases.find(x=>x.rep===rep&&x.id===spec.id);
  if(!newSet){row.previousScoreMatches=['r4','r11','r13'].every(m=>row.methods[m].rankingHash===prev.methods[m==='r13'?'local13':m].rankingHash);}
  row.capture={};
  for(const arm of ['usual','reference']){
    const receipt=await json(join(dir,arm,'capture.json')),p=await json(join(dir,arm,'protocol.json')),l=receipt.localCost;
    row.capture[arm]={epoch:receipt.epochId,build:receipt.build,requestCount:l.calls,responses:l.responses,responseRows:l.responseRows,listenerRows:l.listenerRows,
      requestBytes:l.requestBytes,responseBytes:l.responseBytes,elapsedMs:receipt.ms,rssKiB:receipt.nodePeakKiB,browser:receipt.browser,
      savedHeaps:receipt.heapCount,heapMethods:receipt.heapCost?.byMethod??null,actualSnapshotCalls:receipt.heapCost?.byMethod?.['HeapProfiler.takeHeapSnapshot']?.calls??0,
      referenceProfilerCalls:Object.keys(l.byMethod).filter(k=>k.startsWith('HeapProfiler.')).length,pre:p.pre,action:p.action,post:p.post,common:p.common};
  }
  assert.equal(digest(await readFile(pair)),row.pairSha256);
  row.status=Object.values(row.methods).every(m=>m.status==='produced')?'produced':'cli-failure';
 }catch(error){row.status='evaluation-error';row.error=error.stack;}
 await save(join(work,'score.json'),row);
 console.log(rep,set,spec.id,row.status,row.methods.r14?.targets?.map(t=>t.rank)??'',row.error?.split('\n')[0]??'');
}
await save(join(out,'results.json'),{rep,set,mode,manifestSha256:digest(frozen),rows});
