import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {openSync,closeSync,writeSync} from 'node:fs';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {findBrowser} from '../../src/config.mjs';
import {terminalOperation,leaseProtocol,readLockTable,providerHash} from '../../src/terminal-provider.mjs';
import {measuredSession} from '../../src/local-listener-probe.mjs';
import {browserMemory} from '../local-release/resources.mjs';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {workspace} from './workspace.mjs';

const [dest,rep,flag='on',only,after='ordinary']=process.argv.slice(2),root=resolve(dest);
assert.ok(['a','b'].includes(rep)&&['on','off'].includes(flag));await mkdir(root,{recursive:true});
const planBytes=await readFile(new URL('plan.json',import.meta.url)),plan=JSON.parse(planBytes),cases=[];
const executable=await findBrowser(),html='<!doctype html><meta charset="utf-8"><title>Local workspace</title><output></output>';
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end(html);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const q=JSON.stringify,bytes=x=>Buffer.byteLength(q(x)??'');
try{
for(const family of (rep==='a'?['abort','stream']:['stream','abort']))for(const mode of (rep==='a'?Object.keys(plan.cases):Object.keys(plan.cases).reverse())){
  const name=family+'-'+mode;if(only&&only!==name)continue;
  const dir=join(root,name);await mkdir(dir,{recursive:true});
  try{const existing=JSON.parse(await readFile(join(dir,'capture.json')));cases.push(existing);continue;}catch(e){if(e.code!=='ENOENT')throw e;}
  const exportLater=after==='late-export';if(exportLater)assert.ok(only&&mode==='omission');
  const epoch=randomUUID(),operation=randomUUID(),journal=[],points=[],labels=[],post=[],audit={},files={};
  const row={name,family,mode,rep,flag,epoch,positive:exportLater?[false]:plan.cases[mode],after,files,cost:{},status:'capture-failed'};cases.push(row);
  let browser,c;const wall=performance.now();
  try{
    browser=await chromium.launch({executablePath:executable,headless:true,chromiumSandbox:true});
    const ctx=await browser.newContext({serviceWorkers:'block'}),page=await ctx.newPage();await page.goto(origin);
    const program='globalThis.app=('+workspace.toString()+')('+q(family)+',('+leaseProtocol.toString()+')());';
    row.build=sha(Buffer.from(html+'\n'+program.replaceAll('\r\n','\n')));
    c=measuredSession(await ctx.newCDPSession(page),'terminal-scope');
    async function send(tag,method,params={}){
      const start=performance.now(),result=await c.send(method,params);
      const t=row.cost[tag]??={calls:0,requestBytes:0,responseBytes:0,ms:0,lockRows:0};
      t.calls++;t.requestBytes+=bytes({method,params});t.responseBytes+=bytes(result);t.ms+=performance.now()-start;
      if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
      return result;
    }
    const val=async(code,tag='business')=>(await send(tag,'Runtime.evaluate',{expression:code,returnByValue:true,awaitPromise:true})).result.value;
    await send('common','HeapProfiler.enable');row.browser=await send('common','Browser.getVersion');await val(program+';true','common');
    async function snap(phase,cycle){
      const path=phase+'-'+cycle+'.heapsnapshot',fd=openSync(join(dir,path),'wx'),d=createHash('sha256');
      let size=0;const on=v=>{const buf=Buffer.from(v.chunk);const n=writeSync(fd,buf);assert.equal(n,buf.length);d.update(buf);size+=n;};
      try{await send('heaps','HeapProfiler.collectGarbage');c.on('HeapProfiler.addHeapSnapshotChunk',on);await send('heaps','HeapProfiler.takeHeapSnapshot',{reportProgress:false});}
      finally{c.off('HeapProfiler.addHeapSnapshotChunk',on);closeSync(fd);}
      const sha256=d.digest('hex');files[path]=sha256;row.heapBytes=(row.heapBytes??0)+size;points.push({phase,cycle,path,epochId:epoch,sha256});
    }
    async function remote(expr,group,tag){
      const result=await send(tag,'Runtime.evaluate',{expression:expr,objectGroup:group});
      assert.ok(result.result.objectId);return result.result.objectId;
    }
    async function identity(expr,tag){
      const group=randomUUID();try{const objectId=await remote(expr,group,tag),id=Number((await send(tag,'HeapProfiler.getHeapObjectId',{objectId})).heapSnapshotObjectId);
        assert.ok(id>0);return id;}finally{await send(tag,'Runtime.releaseObjectGroup',{objectGroup:group});}
    }
    const locks=async()=>{const v=await val('('+readLockTable.toString()+')()','receipts');row.cost.receipts.lockRows+=v.held.length+v.pending.length;return v;};
    await snap('baseline',0);const rootId=await identity('app.table','common'),i=rep==='a'?0:1,j=1-i;
    await val('app.open('+i+')');if(mode==='sibling')await val('app.open('+j+')');
    audit.initial=await val('app.work('+i+')');assert.equal(audit.initial,true);
    if(mode==='sibling')assert.equal(await val('app.work('+j+')'),true);
    if(mode==='second-lease')await val('app.peer('+i+')');
    if(mode==='second-owner')await val('app.pin('+i+')');
    await snap('back',1);labels.push(await identity('app.item('+i+')','oracle'));if(mode==='sibling')labels.push(await identity('app.item('+j+')','oracle'));
    const enabled=flag==='on',scope=enabled?await identity('app.scope['+i+']','receipts'):null;
    const key=enabled?await val('app.scope['+i+'].key','receipts'):null;
    let receiver=null;
    function record(kind,at,value){if(enabled)journal.push({seq:journal.length,kind,at,snapshot:points[at].sha256,operation,scope,receiver,value});}
    const group=randomUUID(),kind=family==='abort'?'abort':'stream-close',perform=!['standby','unfinished'].includes(mode);
    let native={operation:'unobserved'},granted=null;
    try{
      const objectId=await remote('app.handle('+i+')',group,'business');
      if(enabled){receiver=Number((await send('receipts','HeapProfiler.getHeapObjectId',{objectId})).heapSnapshotObjectId);assert.ok(receiver>0);
        record('armed',1,await locks());record('request',1,mode==='standby'?'park':kind);}
      if(perform){
        const response=await send('business','Runtime.callFunctionOn',{objectId,functionDeclaration:terminalOperation.toString(),arguments:[{value:family},{value:true}],returnByValue:true,awaitPromise:true});
        native=response.result.value;
      }
    }finally{await send('business','Runtime.releaseObjectGroup',{objectGroup:group});}
    if(perform)granted=await val('app.retire('+i+')');record('completion',1,{native,retirementGranted:granted});
    if(mode==='released')await val('app.erase('+i+')');
    if(mode==='queued')await val('app.enqueue('+i+')');
    if(mode==='rebound')await val('app.rebind('+i+')');
    for(let n=2;n<=4;n++){
      await val('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))','common');
      const x={};if(mode==='sibling')x.sibling=await val('app.work('+j+')','oracle');
      if(mode==='second-lease'||mode==='second-owner')x.legitimate=await val('app.output('+i+','+q(mode==='second-lease'?'lease':'external')+')','oracle');
      await snap(n===4?'followup':'back',Math.min(3,n));
      if(enabled)record('settled',n,await locks());
      if(mode==='rebound'&&n===2)labels.push(await identity('app.item('+i+')','oracle'));
      post.push(x);
    }
    if(mode==='standby'||mode==='rebound'||mode==='unfinished')audit.subsequentWork=await val('app.work('+i+')','oracle');
    else audit.native=await val('app.nativeEffect('+i+')','oracle');
    if(perform&&mode!=='rebound')assert.deepEqual(audit.native,family==='abort'?{delivered:0}:{sinkCloses:1});
    if(['standby','rebound','unfinished'].includes(mode))assert.equal(audit.subsequentWork,true);
    if(mode==='sibling')assert.ok(post.every(x=>x.sibling));if(['second-lease','second-owner'].includes(mode))assert.ok(post.every(x=>x.legitimate));
    if(mode==='queued'){await val('app.admit('+i+')','oracle');audit.queuedConsumerUsed=await val('app.output('+i+',"lease")','oracle');assert.equal(audit.queuedConsumerUsed,true);}
    if(exportLater){audit.exportedAfterFollowup=await val('(()=>{const item=app.table['+q(i===0?'left':'right')+'];document.querySelector("output").textContent=item.text;return document.querySelector("output").textContent===item.text})()','oracle');assert.equal(audit.exportedAfterFollowup,true);}
    audit.retirementGranted=granted;
    const series={schemaVersion:'0.1.0',identity:{kind:'same-isolate',asserted:true,epochId:epoch,statement:'One uninterrupted local Chromium workspace.'},
      points,rootIds:[rootId],selection:{maxGroups:16,maxInstancesPerGroup:8,maxInstances:64}};
    if(enabled){
      const receipt={version:1,epoch,build:row.build,provider:providerHash,origin,operation,scope,key,receiver,journal,points:points.map(p=>[p.phase,p.cycle,p.sha256])};
      await save(join(dir,'terminal.json'),receipt);files['terminal.json']=sha(await readFile(join(dir,'terminal.json')));
      series.terminalReceipt={path:'terminal.json',sha256:files['terminal.json']};
      if(mode!=='unattested')series.terminalSource={provider:providerHash,build:row.build,origin};
    }
    await save(join(dir,'series.json'),series);await save(join(dir,'oracle.json'),{labels,positive:row.positive,audit,post});
    for(const n of ['series.json','oracle.json'])files[n]=sha(await readFile(join(dir,n)));
    row.cdp=c.finish();row.memory=await browserMemory(browser);row.status='frozen';
  }catch(e){row.error=e.stack;}finally{c?.close();await browser?.close();}
  row.wallMs=Math.round(performance.now()-wall);row.nodePeakKiB=process.resourceUsage().maxRSS;
  await save(join(dir,'capture.json'),row);console.log(rep,flag,name,row.status,row.error?.split('\n')[0]??'');
}
}finally{await new Promise(r=>server.close(r));}
if(!only)await save(join(root,'freeze.json'),{rep,flag,planSha256:sha(planBytes),cases});
if(cases.some(x=>x.status!=='frozen'))process.exitCode=1;
