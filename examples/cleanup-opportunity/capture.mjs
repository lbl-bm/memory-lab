import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createHash,randomUUID } from 'node:crypto';
import { openSync,writeSync,closeSync } from 'node:fs';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { findBrowser } from '../../src/config.mjs';
import { registrations } from '../browser-witness/collector.mjs';
import { installWorkload } from './workload.mjs';
import { sessionReader,collection } from './collector.mjs';

const [outArg,mode='on',filter='all']=process.argv.slice(2);
if(!outArg||!['on','off'].includes(mode))throw Error('Usage: capture.mjs NEW_DIRECTORY on|off [all|dev|CASE]');
const out=resolve(outArg),planBytes=await readFile(new URL('plan.json',import.meta.url)),plan=JSON.parse(planBytes);
const sha=b=>createHash('sha256').update(b).digest('hex');
const save=(file,v)=>writeFile(file,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const lib=await readFile(resolve('../memory-lab-registration-review/runs/review-assets/jquery-3.7.1.min.js'));
assert.equal(createHash('sha256').update(lib).digest('base64'),'/JqT3SQfawRcv/BIHPThkBvs0OEvtFFmqPF/lYI/Cxo=');
const script='('+installWorkload.toString()+')();\n//# sourceURL=memory-lab-lifecycle.js';
await mkdir(out,{recursive:false});
const browser=await chromium.launch({executablePath:await findBrowser(),headless:true,chromiumSandbox:true});
const browserCDP=await browser.newBrowserCDPSession();
const freeze={planSha256:sha(planBytes),browser:browser.version(),node:process.version,observer:mode,sourceSha256:sha(script),jquerySha256:sha(lib),cases:[]};
async function capture(spec){
  const start=performance.now(),dir=join(out,spec.id),epochId=randomUUID(),points=[],checkpoints=[],files={},ledger={};
  await mkdir(dir);
  const ctx=await browser.newContext({serviceWorkers:'block'});await ctx.route('**/*',r=>r.abort());
  try{
    const page=await ctx.newPage();await page.setContent('<html><body></body></html>');
    await page.addScriptTag({content:lib.toString('utf8')+'\n//# sourceURL=jquery-3.7.1.js'});await page.addScriptTag({content:script});
    await page.evaluate(s=>app.configure(s),{form:spec.form,mode:spec.mode});
    const cdp=await ctx.newCDPSession(page);await cdp.send('HeapProfiler.enable');
    const session=sessionReader(browserCDP,cdp),identity=await session(),reader=collection(cdp,session,epochId,sha(script));
    const version=await cdp.send('Browser.getVersion'),profile={product:version.product,jsVersion:version.jsVersion,revision:version.revision};
    const enabled=mode==='on' && spec.mode!=='no-receipt';
    async function take(phase,cycle){
      const path=phase+'-'+cycle+'.heapsnapshot',bound=cycle>=3 && phase!=='target',observe=bound && enabled;
      reader.assertNoHandles();
      await cdp.send('HeapProfiler.collectGarbage');await cdp.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});
      if(observe && phase==='back' && cycle===3)await reader.enroll(await page.evaluate(()=>app.actions()));
      const before=phase==='target'?null:await registrations(cdp,['qualityEventRoot']);
      const receiptBefore=observe?await reader.sample():null;
      reader.assertNoHandles();const fd=openSync(join(dir,path),'wx'),chunk=({chunk})=>writeSync(fd,chunk);
      try{
        cdp.on('HeapProfiler.addHeapSnapshotChunk',chunk);
        await cdp.send('HeapProfiler.collectGarbage');await cdp.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});
      }finally{cdp.off('HeapProfiler.addHeapSnapshotChunk',chunk);closeSync(fd);}
      const digest=sha(await readFile(join(dir,path)));files[path]=digest;
      if(phase!=='target'){
        const after=await registrations(cdp,['qualityEventRoot']);
        if(observe)reader.evidence.frames.push({phase,cycle,snapshotSha256:digest,before:receiptBefore,after:await reader.sample()});
        points.push({phase,cycle,path,epochId});checkpoints.push({phase,cycle,snapshotSha256:digest,before,after});
      }
      if(bound)ledger[phase+'-'+cycle]=await reader.ledger(await page.evaluate(()=>app.catalog()));
      return path;
    }
    const baseline=await take('baseline',0);
    const rootId=checkpoints[0].before[0].rootId, rootIds=[rootId];
    let labels,target;
    for(let cycle=1;cycle<=5;cycle++){
      await page.evaluate(c=>app.mount(c),cycle);
      if(cycle===1){target=await take('target',1);labels=await reader.oracleIds(spec.positive.length);}
      if(cycle===5)await page.evaluate(()=>app.later());
      await page.evaluate(()=>app.settle());
      await take('back',cycle);
      if(cycle===3){
        if(enabled)await reader.invoke(checkpoints.at(-1));
        else await page.evaluate(()=>{for(const key of app.actions())app.dispatch(app.lookup(key));});
      }
    }
    const response=await page.evaluate(()=>app.behavior());await page.evaluate(()=>app.settle());
    const last=await take('followup',5);
    const heap=JSON.parse(await readFile(join(dir,last),'utf8')),fields=heap.snapshot.meta.node_fields,reachable=new Set();
    for(let i=fields.indexOf('id');i<heap.nodes.length;i+=fields.length)if(labels.includes(heap.nodes[i]))reachable.add(heap.nodes[i]);
    const presence=labels.map(id=>reachable.has(id));
    const series={schemaVersion:'0.1.0',identity:{kind:'same-isolate',asserted:true,epochId,session:identity,statement:'One uninterrupted browser target, V8 isolate and document in this capture.'},
      rootIds,points,selection:plan.selection,listenerInventory:{version:1,authority:'caller-collected-cdp',epochId,profile,checkpoints},
      ...(enabled?{cleanupEvidence:reader.evidence}:{})};
    await page.evaluate(()=>app.finish());await page.evaluate(()=>app.settle());
    const afterDrain=await page.evaluate(()=>app.behavior());
    const oracle={labels,presence,response,afterDrain,ledger};
    await save(join(dir,'series.json'),series);await save(join(dir,'oracle.json'),oracle);
    const cost={enabled,...reader.cost,sidecarBytes:enabled?Buffer.byteLength(JSON.stringify(reader.evidence)):0,captureMs:Math.round(performance.now()-start)};
    await save(join(dir,'cost.json'),cost);
    for(const f of ['series.json','oracle.json','cost.json'])files[f]=sha(await readFile(join(dir,f)));
    return {id:spec.id,status:labels.every(Number.isSafeInteger)&&JSON.stringify(presence)===JSON.stringify(spec.presence)?'frozen':'oracle-mismatch',files,triple:[baseline,target,last],presence};
  }finally{await ctx.close();}
}
try{
  for(const spec of plan.cases.filter(c=>(mode==='on'||plan.observerControls.includes(c.id))&&(filter==='all'||filter==='dev'&&c.split==='development'||filter===c.id))){
    try{freeze.cases.push(await capture(spec));}catch(e){freeze.cases.push({id:spec.id,status:'capture-failed',error:e.stack});}
    const r=freeze.cases.at(-1);console.log(r.id,r.status,r.error??'');
  }
}finally{await browser.close();}
await save(join(out,'freeze.json'),freeze);
if(freeze.cases.some(r=>r.status!=='frozen'))process.exitCode=1;
