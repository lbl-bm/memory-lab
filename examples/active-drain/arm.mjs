import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdir,readFile,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {findBrowser} from '../../src/config.mjs';
import {sha,save,heapId,collector} from '../paired-lifecycle/collect.mjs';
import {localProbe,measuredSession} from '../../src/local-listener-probe.mjs';
import {closedProvider} from '../observation-capability/provider.mjs';
import {browserMemory} from '../local-release/resources.mjs';
import {installMailbox} from '../family-exchange/mailbox.mjs';
import {installDesk} from './workflow.mjs';
import {destination,readDatabase} from './destination.mjs';

const [folder,arm,configPath]=process.argv.slice(2),dir=resolve(folder),cfg=JSON.parse(await readFile(configPath));
const {family,kind,focus,inputs,tags,run}=cfg,peer=focus==='left'?'right':'left',ref=arm==='reference';
const mailbox=cfg.workflow==='mailbox';
const options={...(mailbox?{pressure:['pressure','pressureClean'].includes(kind),cleanBacklog:kind==='pressureClean'}:{}),auto:kind==='automatic',sharedSite:kind==='collision',reserve:kind==='otherOwner',truncate:kind==='wrongBytes',changePeer:kind==='siblingDrift',defer:kind==='delayed'};
const html=(await readFile(new URL('workflow.html',import.meta.url),'utf8')).replaceAll('\r\n','\n');
const scripts=['window.settings={};',('('+(mailbox?installMailbox:installDesk).toString()+')();').replaceAll('\r\n','\n')],scriptDigests=scripts.map(sha),documentSha256=sha(html),build=sha(JSON.stringify([documentSha256,...scriptDigests]));
const url=mailbox?'http://workspace.test/mailbox':'http://workspace.test/delivery',auditUrl='http://workspace.test/verify-delivery',urls=scripts.map((_,i)=>new URL('/bundle'+i+'.js',url).href),scopes=['#desk','#reserve'];
const operation={selector:'#deliver-'+focus,scope:scopes[0],region:'#main'};
const recipe={channel:family,owner:operation.scope,selector:operation.selector,region:operation.region,primary:focus,peer,payloads:[inputs[focus],inputs[peer]],tags};
const common=[],commands=[],labels={},files={},stages=[],observations=[],points=[],checkpoints=[];
const t0=performance.now();await mkdir(dir);
const browser=await chromium.launch({executablePath:await findBrowser(),headless:true,chromiumSandbox:true});
try{
 const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:true}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const safety=await closedProvider({page,context:ctx,html,scripts,url,urls,enabled:true,build,run});
 await ctx.route('**/*',r=>{const u=r.request().url();if(u===auditUrl)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Read only</title>'});safety.delivery(r.request());
   const i=urls.indexOf(u);return u===url?r.fulfill({contentType:'text/html;charset=UTF-8',body:html}):i>=0?r.fulfill({contentType:'text/javascript;charset=UTF-8',body:scripts[i]}):r.abort();});
 await page.goto(url);for(const u of urls)await page.addScriptTag({url:u});
 const local=measuredSession(await ctx.newCDPSession(page),ref?'reference':'usual-local');
 const probe=await localProbe(local,scopes,urls.map((url,i)=>({url,sha256:scriptDigests[i]})),{},safety),epoch=probe.binding.epoch;
 const legacy=ref?null:measuredSession(await ctx.newCDPSession(page),'ordinary-heap');
 if(legacy){await legacy.send('HeapProfiler.enable');await legacy.send('Debugger.enable');}
 const snap=legacy?await collector(legacy,scopes,scriptDigests,{},safety,{streamDigest:true,primeEveryStage:false}):null;
 const dest=await destination(page,ctx,family);
 await page.evaluate(v=>desk.setup(v),{profile:family,focus,inputs,options});
 const log=s=>{commands.push(s);common.push(s);},primaryKey=dest.key(focus,'delivery');
 const preview=(who,tag)=>page.evaluate(([who,tag])=>desk.preview(who,tag),[who,tag]);
 const click=async s=>{await page.locator(s).click();await page.evaluate(()=>desk.flush());};
 const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 const sideState=async()=>{const [main,side,other]=await Promise.all([page.locator('#main .surface').count(),page.locator('#side .surface').count(),preview(peer,'probe')]);
   return {main,side,other:other.length===1?'active':'inactive'};};
 let rootIds=null,ready=null,prior=null,snapshotMs=0;
 async function take(phase,cycle){
   const seq=stages.length,tag=seq?tags[seq-1]:null,pk=tag?dest.key(peer,tag):null;
   if(tag)await page.evaluate(([s,tag])=>desk.copy(s,tag),[peer,tag]);
   const [primary,other=[]]=await dest.read(pk?[primaryKey,pk]:[primaryKey],pk);
   const t=performance.now(),a=await probe.stage(phase,cycle),e=legacy?await snap(dir,phase,cycle):null,b=await probe.stage(phase,cycle);snapshotMs+=performance.now()-t;
   if(e){files[e.path]=e.snapshotSha256;if(seq===1)ready=e;else{const {path,...inv}=e;points.push({phase,cycle,path,epochId:epoch});checkpoints.push(inv);}
     if(!seq)rootIds=e.before.map(o=>o.rootId);}
   const frame={run,epochId:epoch,seq,phase,cycle,prior,before:a.owners,after:b.owners,usualHeapSha256:e?.snapshotSha256??null};
   prior=sha(JSON.stringify(frame));stages.push({...frame,digest:prior});
   observations.push({index:seq,phase,cycle,stageDigest:prior,primaryKey,primary,peerKey:pk,peer:other});log('observe '+(phase==='back'?'back'+cycle:phase));
 }
 log('setup '+sha(JSON.stringify([inputs,options,focus,family,tags])));await take('baseline',0);
 if(mailbox&&legacy)rootIds.push(await heapId(legacy,'desk.backlog'));
 await page.evaluate(()=>desk.mount());log('mount');
 const expected=(who,tag)=>inputs[who]+'|'+tag;
 assert.deepEqual(await preview(focus,'ready'),[expected(focus,'ready')]);assert.deepEqual(await preview(peer,'ready'),[expected(peer,'ready')]);
 const pre={...await sideState(),value:'active',closed:'',attachment:'1'};await take('ready',0);
 if(legacy)for(const [key,who] of [['focus',focus],['peer',peer]])labels[key]=await heapId(legacy,'desk.item('+JSON.stringify(who)+')');
 let action=null,actionMs=0;
 if(ref&&kind!=='aa'){const ts=performance.now();await click(operation.selector);actionMs=performance.now()-ts;commands.push('invoke '+operation.selector);
   const left=await preview(focus,'after');action={...operation,remaining:String(left.length),completion:left.length?'pending':'done'};}
 const beforeClose=String((await preview(focus,'before')).length);
 await click('#close');log('close');const post=[];
 for(let j=1;j<=4;j++){if(mailbox){await page.evaluate(n=>desk.step(n),j);log('advance mailbox '+j);}await settle();post.push({...await sideState(),closed:'settled'});await take(j===4?'followup':'back',Math.min(j,3));}
 const localData={version:1,run,arm,observer:safety.header(probe.binding),binding:probe.binding,build,route:url,scopeKeys:scopes,stages,finalDigest:prior,cost:local.finish()};
 const keys=[primaryKey,...tags.map(tag=>dest.key(peer,tag))];
 async function recheck(){
   if(family==='download')return {kind:'completed-download-ledger',keys,rows:await dest.read(keys)};
   const audit=await ctx.newPage();try{await audit.goto(auditUrl);return {kind:'separate-page-readonly-transaction',keys,rows:await audit.evaluate(readDatabase,keys)};}finally{await audit.close();}
 }
 // Capture capability is sealed before another document is created. Its read-only audit runs after the last formal checkpoint.
 const reopened=await recheck(),delivery19={version:1,run,epoch,route:url,build,recipe,commands,stages:observations,reopened,
   source:family==='download'?'completed-download-stream':'independent-readonly-transaction'};
 let later=null,ownerResponse=null;
 if(['normal','pressure','pressureClean'].includes(kind)&&!ref||kind==='delayed'&&ref){if(kind!=='delayed')await click(operation.selector);else await page.evaluate(()=>desk.finish());
   const [seen]=await dest.read([primaryKey],primaryKey);later=seen;assert.deepEqual(seen,[{key:primaryKey,body:expected(focus,'delivery')}]);}
 if(kind==='otherOwner'){ownerResponse=await page.evaluate(()=>desk.reserve());assert.deepEqual(ownerResponse,[inputs[focus]]);}
 let externalAck=null;
 if(mailbox&&options.pressure){const audit=await ctx.newPage();try{await audit.goto(auditUrl);const keys=Array.from({length:20},(_,i)=>'closed-'+i);externalAck=await audit.evaluate(readDatabase,keys);for(const [i,v] of externalAck.entries())assert.deepEqual(v,[{key:keys[i],body:inputs[focus]+'|ack-'+i}]);}finally{await audit.close();}}
 assert.deepEqual(errors,[]);
 const protocol={version:1,epochId:epoch,observerRun:run,build,scriptDigests,documentSha256,scopeKeys:scopes,route:url,pre,action,beforeClose,post,common,delivery19,...(ready?{ready}:{})};
 const json={'protocol.json':protocol,'local.json':localData,'oracle.json':{labels,kind,focus,peer,inputs,primaryKey,later,ownerResponse,observations,reopened,...(mailbox?{externalAck,backlogRoot:rootIds?.at(-1)??null}:{})}};
 if(legacy)json['series.json']={schemaVersion:'0.1.0',identity:{kind:'same-isolate',asserted:true,epochId:epoch,statement:'Uninterrupted ordinary Chromium process, declared by collector.'},rootIds,points,
   selection:{maxGroups:16,maxInstances:64,maxInstancesPerGroup:8},observerCost:legacy.work.census,listenerInventory:{version:1,epochId:epoch,profile:probe.binding.profile,authority:'caller-collected-cdp',checkpoints}};
 for(const [k,v] of Object.entries(json)){await save(join(dir,k),v);files[k]=sha(await readFile(join(dir,k)));}
 const heapBytes=(await Promise.all(Object.keys(files).filter(k=>k.endsWith('.heapsnapshot')).map(k=>stat(join(dir,k))))).reduce((n,v)=>n+v.size,0);
 const memory=await browserMemory(browser);
 const result={run,arm,files,epoch,build,profile:probe.binding.profile,heapBytes,heapCount:ref?0:6,heapCost:legacy?.finish()??null,localCost:localData.cost,
  destinationCost:dest.finish(),independentAuditPages:family==='indexeddb'?1+Number(mailbox&&options.pressure):0,actionMs,snapshotMs,wallMs:performance.now()-t0,browser:memory,nodePeakKiB:process.resourceUsage().maxRSS};
 await save(join(dir,'capture.json'),result);
}finally{await browser.close();}
