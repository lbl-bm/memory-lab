import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {openSync,closeSync,writeSync} from 'node:fs';
import {mkdir,readFile,access} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {chromium} from 'playwright-core';
import {findBrowser} from '../../src/config.mjs';
import {measuredSession} from '../../src/local-listener-probe.mjs';
import {browserMemory} from '../local-release/resources.mjs';
import {save,sha} from '../paired-lifecycle/collect.mjs';
import {workspace} from './workspace.mjs';

const [dest,rep,only]=process.argv.slice(2),root=resolve(dest),q=JSON.stringify;
assert.ok(['a','b'].includes(rep));await mkdir(root,{recursive:true});
const plan=JSON.parse(await readFile(new URL('plan.json',import.meta.url))),op=['channel','mutation'];
const keys=Object.keys(plan.cases),cases=[];
const order=rep==='a'?op:op.toReversed(),modes=rep==='a'?keys:keys.toReversed();
const executable=await findBrowser();
for(const family of order)for(const mode of modes){
  const id=family+'-'+mode;if(only&&only!==id)continue;
  const dir=join(root,id);await mkdir(dir,{recursive:true});
  try{await access(join(dir,'capture.json'));const old=JSON.parse(await readFile(join(dir,'capture.json')));assert.equal(old.status,'complete');cases.push(old);continue;}
  catch(e){if(e.code!=='ENOENT')throw e;}
  const epoch=randomUUID(),cost={},points=[],rounds=[],labels=[[],[]],audit=[],manifest={},timings=[];
  const positive=['accumulate','mixed','replace'].includes(mode);
  const wall=performance.now(),browser=await chromium.launch({executablePath:executable,headless:true,chromiumSandbox:true});
  const ctx=await browser.newContext(),page=await ctx.newPage(),cdp=measuredSession(await ctx.newCDPSession(page),'batch-local');
  const program='globalThis.app=('+workspace.toString()+')('+q(family)+');true';
  const recipe=sha(Buffer.from(program.replaceAll('\r\n','\n')));
  try{
    await page.setContent('<!doctype html><meta charset="utf-8"><title>Workspace</title><output></output>');
    async function send(tag,method,params={}){
      const start=performance.now(),v=await cdp.send(method,params);
      const c=cost[tag]??={calls:0,requestBytes:0,responseBytes:0,ms:0};
      c.calls++;c.requestBytes+=Buffer.byteLength(q({method,params}));c.responseBytes+=Buffer.byteLength(q(v));c.ms+=performance.now()-start;
      if(v.exceptionDetails)throw Error(v.exceptionDetails.exception?.description??v.exceptionDetails.text);return v;
    }
    const val=async(expr,tag='business')=>(await send(tag,'Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true})).result.value;
    async function identity(expr,tag){
      const objectGroup=randomUUID();
      try{
        const {result}=await send(tag,'Runtime.evaluate',{expression:expr,objectGroup});
        if(!result.objectId)return null;
        const n=Number((await send(tag,'HeapProfiler.getHeapObjectId',{objectId:result.objectId})).heapSnapshotObjectId);assert.ok(n>0);return n;
      }finally{await send(tag,'Runtime.releaseObjectGroup',{objectGroup});}
    }
    async function snap(file,phase,cycle,index){
      const start=performance.now(),quiet=await val('app.fence()','quiet');
      assert.deepEqual(quiet.before,[cycle*2,cycle*2,0]);assert.deepEqual(quiet.after,quiet.before);
      assert.equal(quiet.frames,2);assert.equal(quiet.taskAcks,1);
      const path=file+'.heapsnapshot',fd=openSync(join(dir,path),'wx'),digest=createHash('sha256');
      let byteCount=0,snapStart=performance.now();
      const chunk=({chunk})=>{const b=Buffer.from(chunk);assert.equal(writeSync(fd,b),b.length);digest.update(b);byteCount+=b.length;};
      try{
        await send('heaps','HeapProfiler.collectGarbage');cdp.on('HeapProfiler.addHeapSnapshotChunk',chunk);
        await send('heaps','HeapProfiler.takeHeapSnapshot',{reportProgress:false});
      }finally{cdp.off('HeapProfiler.addHeapSnapshotChunk',chunk);closeSync(fd);}
      const heapMs=performance.now()-snapStart,after=await val('app.state()','quiet');assert.deepEqual(after,quiet.before);
      const sha256=digest.digest('hex');manifest[path]=sha256;
      timings.push({path,bytes:byteCount,heapMs,withQuietMs:performance.now()-start});
      return [{phase,cycle,path,epochId:epoch,sha256},{ordinal:index,epoch,phase,cycle,sha256,recipe,
        samples:[quiet.before,quiet.after,after],frames:quiet.frames,taskAcks:quiet.taskAcks}];
    }
    const version=await send('setup','Browser.getVersion');await send('setup','HeapProfiler.enable');
    await val(program,'setup');const seeded=['replace','lateReplace'].includes(mode);
    if(seeded)await val('app.seed()');
    const add=async(...args)=>{const [p,w]=await snap(...args);points.push(p);rounds.push(w);};
    await add('base','baseline',0,0);const rootId=await identity('app.root','setup');assert.ok(rootId);
    for(let r=1;r<=4;r++){
      await val('app.run('+r+')');
      if(seeded)await val('app.replace('+r+')');
      if(mode==='released')await val('app.clear(0)');
      if(mode==='rotate')await val('app.trim(0,'+(r-1)+')');
      if(mode==='shared'){const h=await val('app.read(0)');assert.equal(h.count,r);assert.equal(h.sum,h.rendered);audit.push({event:'history-consumed',r,...h});}
      if(mode==='mixed'){await val('app.trim(1,'+(r-1)+')');const h=await val('app.read(1)');assert.equal(h.count,Math.min(2,r));audit.push({event:'sibling-consumed',r,...h});}
      else await val('app.clear(1)');
      await add('back-'+r,'back',r,r);
      for(let l=0;l<2;l++)labels[l].push(await identity('app.item('+l+','+r+')','oracle'));
    }
    if(mode==='delayed'){const h=await val('app.read(0)');assert.equal(h.count,4);audit.push({event:'drained-before-passive',...h});await val('app.clear(0)');}
    await add('passive','followup',4,5);
    async function exportLater(when){
      const h=await val('app.read(0)');assert.equal(h.count,4);assert.equal(h.sum,322);assert.equal(h.rendered,h.sum);
      await val('app.clear(0)');assert.equal((await val('app.read(0)')).count,0);
      audit.push({event:'exported-and-cleared',when,...h});
    }
    if(mode==='late')await exportLater('before-extra');
    if(mode==='shared'){const h=await val('app.read(0)');assert.equal(h.count,4);audit.push({event:'later-history-consumed',...h});}
    const [extra,extraWork]=await snap('after-opportunity','followup',4,5);
    if(mode==='lateReplace')await exportLater('after-extra');
    if(positive){assert.ok(labels[0].every(v=>Number.isSafeInteger(v)));assert.equal(new Set(labels[0]).size,4);}
    function descriptor(ps,ws){return {schemaVersion:'0.1.0',identity:{kind:'same-isolate',asserted:true,epochId:epoch,statement:'Single local Chromium isolate through all workload rounds.'},
      rootIds:[rootId],points:ps,batchWork:{version:1,epoch,recipe,points:ws},selection:{maxGroups:16,maxInstancesPerGroup:8,maxInstances:64}};}
    await save(join(dir,'series.json'),descriptor(points,rounds));
    await save(join(dir,'extended.json'),descriptor([...points.slice(0,-1),extra],[...rounds.slice(0,-1),extraWork]));
    await save(join(dir,'oracle.json'),{positive,targets:positive?labels[0]:[],main:labels[0],side:labels[1],audit});
    for(const f of ['series.json','extended.json','oracle.json'])manifest[f]=sha(await readFile(join(dir,f)));
    const resource=await browserMemory(browser);
    const row={id,rep,family,mode,epoch,positive,manifest,version,node:process.version,timings,cost,cdp:cdp.finish(),resource,
      collectorPeakKiB:process.resourceUsage().maxRSS,wallMs:Math.round(performance.now()-wall),status:'complete'};
    await save(join(dir,'capture.json'),row);cases.push(row);
    console.log(rep,id,'frozen');
  }finally{cdp.close();await browser.close();}
}
if(!only){assert.equal(cases.length,18);await save(join(root,'captures.json'),cases);}
