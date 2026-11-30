import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,readFile} from 'node:fs/promises';
import {openSync,closeSync,writeSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {findBrowser} from '../../src/config.mjs';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {measuredSession} from '../../src/local-listener-probe.mjs';
import {browserMemory} from '../local-release/resources.mjs';
import {workspaceApplication} from './workflow.mjs';
const [destination,rep,only]=process.argv.slice(2),out=resolve(destination);
assert.ok(['a','b'].includes(rep));await mkdir(out,{recursive:true});
const planBytes=await readFile(new URL('plan.json',import.meta.url)),plan=JSON.parse(planBytes),receipts=[];
const executable=await findBrowser();
function contains(heap,ids){const f=heap.snapshot.meta.node_fields,seen=new Set(ids),present=new Set();for(let p=f.indexOf('id');p<heap.nodes.length;p+=f.length)if(seen.has(heap.nodes[p]))present.add(heap.nodes[p]);return ids.map(id=>present.has(id));}
for(const family of rep==='a'?['svg','channel']:['channel','svg']){
  for(const mode of rep==='a'?plan.cases:[...plan.cases].reverse()){
    const name=family+'-'+mode;if(only&&only!==name)continue;const dir=join(out,name);
    await mkdir(dir,{recursive:true});
    try{const done=JSON.parse(await readFile(join(dir,'receipt.json')));receipts.push(done);continue;}catch(e){if(e.code!=='ENOENT')throw e;}
    const epochId=randomUUID(),row={family,mode,name,rep,epochId,positive:plan.labels[mode],files:{}};receipts.push(row);
    let browser,client;const start=performance.now();
    try{
      browser=await chromium.launch({executablePath:executable,headless:true,chromiumSandbox:true});
      const ctx=await browser.newContext({serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
      const html='<!doctype html><title>Workspace</title>'+(family==='svg'?'<svg id="screen" width="300" height="60"></svg>':'<output id="screen"></output>');
      const program='('+workspaceApplication.toString()+')('+JSON.stringify(family)+');';
      await page.setContent(html);await page.addScriptTag({content:program});row.build=sha(html+'\n'+program);
      client=measuredSession(await ctx.newCDPSession(page),'ordinary-aba');
      const c=client;await c.send('HeapProfiler.enable');row.browser=await c.send('Browser.getVersion');
      async function snap(phase,cycle){
        const path=phase+'-'+cycle+'.heapsnapshot',fd=openSync(join(dir,path),'wx'),chunk=v=>writeSync(fd,v.chunk);
        try{await c.send('HeapProfiler.collectGarbage');c.on('HeapProfiler.addHeapSnapshotChunk',chunk);await c.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});}
        finally{c.off('HeapProfiler.addHeapSnapshotChunk',chunk);closeSync(fd);}
        const bytes=await readFile(join(dir,path)),digest=sha(bytes);row.files[path]=digest;
        return {phase,cycle,path,epochId,sha256:digest};
      }
      async function identity(expression,group,release=true){
        try{
          const v=await c.send('Runtime.evaluate',{expression,objectGroup:group});assert.ok(v.result.objectId&&!v.exceptionDetails);
          const n=Number((await c.send('HeapProfiler.getHeapObjectId',{objectId:v.result.objectId})).heapSnapshotObjectId);assert.ok(n>0);return n;
        }finally{if(release)await c.send('Runtime.releaseObjectGroup',{objectGroup:group});}
      }
      const points=[await snap('baseline',0)],root=await identity('globalThis.workspace','declaration');
      const third=mode==='active-sibling',n=third?3:2;
      const before=await page.evaluate(n=>window.openWork(n),n);assert.deepEqual(before,Array(n).fill(true));
      const active=await snap('active',1),labels=[];
      for(let i=0;i<n;i++)labels.push(await identity('globalThis.selectedWork('+i+')','oracle'));
      if(mode==='inspector-only')assert.equal(await identity('globalThis.selectedWork(0)','deliberate-inspector-control',false),labels[0]);
      const retain=['terminal-selective','parked-twin','active-sibling','no-return'].includes(mode);
      const closed=await page.evaluate(v=>window.closeWork(v),{retain,restore:mode!=='no-return',keepThird:third,weakFirst:mode==='only-weak'}),post=[];
      for(let i=1;i<=4;i++){
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        post.push(await page.evaluate(v=>window.publicCheck(v),third));points.push(await snap(i===4?'followup':'back',Math.min(i,3)));
      }
      const audit={};if(mode==='parked-twin'){audit.actualResume=await page.evaluate(()=>window.resumeFirst());assert.equal(audit.actualResume,true);}
      if(third)assert.ok(post.every(p=>p.third===true));
      const last=JSON.parse(await readFile(join(dir,points.at(-1).path))),presence=contains(last,labels);
      if(mode==='inspector-only'){
        await c.send('Runtime.releaseObjectGroup',{objectGroup:'deliberate-inspector-control'});
        const after=await snap('inspector-released',4);audit.afterInspectorRelease=contains(JSON.parse(await readFile(join(dir,after.path))),labels);
        assert.ok(presence[0]&&!audit.afterInspectorRelease[0]);audit.afterInspectorDigest=after.sha256;
      }
      if(mode==='only-weak')audit.weakAfter=await page.evaluate(()=>window.weakAfter());
      assert.equal(errors.length,0);assert.equal(presence[0],retain||mode==='inspector-only');assert.equal(presence[1],false);
      await save(join(dir,'series.json'),{schemaVersion:'0.1.0',identity:{kind:'same-isolate',asserted:true,epochId,statement:'One uninterrupted fresh ordinary Chromium page.'},points,rootIds:[root],
        selection:{maxGroups:16,maxInstancesPerGroup:8,maxInstances:64},abaActive:active});
      await save(join(dir,'oracle.json'),{labels,positive:row.positive,presence,before,closed,post,audit});
      for(const f of ['series.json','oracle.json'])row.files[f]=sha(await readFile(join(dir,f)));
      row.cdp=c.finish();assert.ok(!Object.keys(row.cdp.byMethod).some(k=>k.startsWith('DOMDebugger.')||k.startsWith('Debugger.')));
      row.memory=await browserMemory(browser);row.status='frozen';
    }catch(e){row.status='capture-failed';row.error=e.message;}finally{client?.close();await browser?.close();}
    row.wallMs=Math.round(performance.now()-start);row.nodePeakKiB=process.resourceUsage().maxRSS;
    await save(join(dir,'receipt.json'),row);console.log(rep,name,row.status,row.error??'');
  }
}
if(!only)await save(join(out,'freeze.json'),{rep,planSha256:sha(planBytes),receipts});
if(receipts.some(x=>x.status!=='frozen'))process.exitCode=1;
