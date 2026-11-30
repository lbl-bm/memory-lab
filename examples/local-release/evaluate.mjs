import assert from 'node:assert/strict';
import {mkdir,readFile,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {json,save,root,home,plan,refs,invoke,measured,verifyFiles,archiveReferenceControl,digest,hash} from './eval-tools.mjs';
const [outArg,rep,rawArg='runs/r13-local',engArg='runs/r13-local/engines',mode='all',freezeMode='locked']=process.argv.slice(2);
if(!outArg||!['a','b'].includes(rep)||!['all','serial'].includes(mode))throw Error('Usage: evaluate.mjs NEW_OUTPUT a|b [RAW_PARENT] [ENGINES] [all|serial] [locked|recapture]');
const out=resolve(outArg),raw=resolve(rawArg),eng=resolve(engArg);await mkdir(out);assert.deepEqual(await json(join(eng,'refs.json')),refs);
const name='r13-'+rep,base=join(raw,name),bytes=await readFile(join(base,'freeze.json')),manifest=JSON.parse(bytes);
if(freezeMode==='locked')assert.equal(bytes.toString().replaceAll('\r\n','\n'),(await readFile(join(home,'frozen-'+rep+'.json'),'utf8')).replaceAll('\r\n','\n'));
assert.deepEqual(manifest.cases.map(r=>r.id),plan.cases.map(r=>r.id));
const rows=[];const label=digest(out).slice(0,12);
for(const spec of plan.cases){
 if(mode==='serial'&&!['S3','T1','F1','M1'].includes(spec.id))continue;
 const rec=manifest.cases.find(r=>r.id===spec.id),dir=join(base,rec.id),work=join(out,rec.id);await mkdir(work);
 const row={id:spec.id,rep,set:spec.set,form:spec.form,mode:spec.mode,positive:spec.positive,status:rec.status,methods:{}};rows.push(row);
 if(rec.status!=='frozen'){row.error=rec.error;continue;}
 const pair=join(dir,'pair.json'),series=join(dir,'usual/series.json');
 const check=async()=>{for(const a of ['usual','reference']){await verifyFiles(join(dir,a),rec.arms[a].files);assert.equal(digest(await readFile(join(dir,a,'capture.json'))),rec.arms[a].receiptSha256);}
  assert.equal(digest(await readFile(pair)),rec.pairSha256);};
 await check();row.hashes={series:rec.arms.usual.files['series.json'],pair:rec.pairSha256,usual:rec.arms.usual.files['local.json'],reference:rec.arms.reference.files['local.json']};
 let full=pair;if(spec.set==='known'){const legacy=await archiveReferenceControl(dir,rep,spec.id,rec,label);full=legacy.path;row.historicalReference=legacy.proof;assert.ok(legacy.proof.exactBuild);}
 const methods=['r4','r11','strict12','diagnostic12','local13'];if(rep==='b')methods.reverse();
 const calls={};for(const m of methods)calls[m]=await invoke(eng,m,series,m==='local13'?pair:m==='r4'?null:full,join(work,m));
 await check();
 const oracle=await json(join(dir,'usual/oracle.json')),refOracle=await json(join(dir,'reference/oracle.json'));assert.equal(oracle.labels.length,spec.positive.length);
 for(const m of methods){
  row.methods[m]=measured(calls[m],oracle.labels,spec.positive,oracle.presence);
  row.methods[m].inputKind=m==='r4'?'single':m==='local13'?'fresh-local-reference':spec.set==='known'?'archived-full-reference-control':'incompatible-local-receipt';
  if(spec.set!=='known'&&!['r4','local13'].includes(m))row.methods[m].pairedCapability='no-compatible-full-reference';}
 row.oracle={ids:oracle.labels,presence:oracle.presence,usualBehavior:oracle.behavior,referenceBehavior:refOracle.behavior,usualRegistry:oracle.registry,referenceRegistry:refOracle.registry};
 row.capture={};for(const a of ['usual','reference']){
  const x=await json(join(dir,a,'capture.json'));row.capture[a]={ms:x.ms,heapCount:x.heapCount,heapBytes:x.heapBytes,local:x.localCost,ordinary:x.heapCost,nodePeakKiB:x.nodePeakKiB,browser:x.browser,build:x.build};
  if(a==='reference'){assert.equal(x.heapCount,0);assert.equal(x.heapCost,null);assert.ok(!Object.keys(x.localCost.byMethod).some(m=>m.startsWith('HeapProfiler')));}
 }
 const x=row.methods.local13;
 if(x.status==='produced'){
  const receipt=await json(join(dir,'reference/local.json'));row.expandedReference={ownerPages:receipt.stages.reduce((n,s)=>n+s.before.length+s.after.length,0),
   rawListenerRows:receipt.stages.reduce((n,s)=>n+[...s.before,...s.after].reduce((v,o)=>v+o.rows.length,0),0),
   scopeLimit:32,stages:receipt.stages.length};
  row.budget={groups:x.counts.selectedGroups,objects:x.selected.length,maxPerGroup:x.maxPerFamily,graphWork:x.entry?.work.totalGraphWork,
   additional:x.entry?.work.charged,literal:x.resources.pathEdges,added:x.entry?.added,displaced:x.entry?.displaced,within:x.entry?.work.withinColdLimit};
 }
 await save(join(work,'score.json'),row);console.log(row.id,row.methods.local13.status,row.methods.local13.targets?.map(t=>t.rank),row.budget?.graphWork);
}
await save(join(out,'results.json'),{rep,refs,mode,manifestSha256:digest(bytes),rows});
