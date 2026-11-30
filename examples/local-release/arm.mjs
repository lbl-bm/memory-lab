import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {randomUUID,createHash} from 'node:crypto';
import {mkdir,readFile,stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {findBrowser} from '../../src/config.mjs';
import {sha,save,heapId,collector} from '../paired-lifecycle/collect.mjs';
import {installExplicit} from '../paired-lifecycle/explicit-workflow.mjs';
import {install} from '../paired-entry/workflow.mjs';
import {installControls} from './controls.mjs';
import {localProbe,measuredSession} from '../../src/local-listener-probe.mjs';
import {browserMemory} from './resources.mjs';
import {closedProvider} from '../observation-capability/provider.mjs';
const [folder,caseId,arm,run,rep='a',probeSwitch='on',purpose='score',fixture='r13']=process.argv.slice(2);
const disclosure=fixture==='disclosure',select=fixture==='select';
const plan=JSON.parse(await readFile(new URL(select?'../observation-capability/plan.json':disclosure?'../action-attribution/plan.json':'plan.json',import.meta.url))),spec=(select?plan.newCases:plan.cases).find(s=>s.id===caseId);
assert.ok(spec&&['usual','reference'].includes(arm)&&['on','off'].includes(probeSwitch)&&['a','b'].includes(rep));
const dir=resolve(folder);await mkdir(dir);const ref=arm==='reference',on=probeSwitch==='on',form=select?'select':disclosure?'disclosure':spec.id==='S3'?'explicit':spec.id==='T1'?'transport':spec.id==='C1'?'chart':spec.id[0]==='F'?'form':'media';
const previous=form==='explicit'?'../memory-lab-paired-lifecycle/runs/locked/r11-confirm-'+rep+'/'+caseId: '../memory-lab-paired-entry/runs/r12-'+rep+'/'+caseId;
const prev=spec.set==='known'?JSON.parse(await readFile(join(previous,'usual/protocol.json'))):null;
const settings=form==='explicit'?{family:'explicit-listener',second:false,side:true,saved:false,ambiguous:false,deferred:false,clean:false,mounted:false,background:false}:
 {form,mode:spec.mode};
const f=select?(await import('../observation-capability/workflow.mjs')).installSelect:disclosure?(await import('../action-attribution/workflow.mjs')).installDisclosure:form==='explicit'?installExplicit:['transport','chart'].includes(form)?install:installControls;
function match(s,expected){if(!expected)return s;const lf=s.replaceAll('\r\n','\n');const options=[s,lf,lf.replaceAll('\n','\r\n')];
 const actual=options.find(v=>sha(v)===expected);assert.ok(actual,'Frozen public source differs');return actual;}
const html=match(await readFile(new URL(disclosure?'../action-attribution/disclosure.html':form==='explicit'?'../paired-lifecycle/workflow.html':['transport','chart'].includes(form)?'../paired-entry/workflow.html':'controls.html',import.meta.url),'utf8'),prev?.documentSha256);
const script=['window.settings='+JSON.stringify(settings)+';','('+f.toString()+')();'];
if(select&&spec.mode==='unreviewed-source')script.push('void 0;');
if(form==='chart'){
 const bytes=await readFile('../memory-lab-paired-entry/runs/assets/chart.js-4.5.1.tgz');
 assert.equal(createHash('sha512').update(bytes).digest('base64'),'GIjfiT9dbmHRiYi6Nl2yFCq7kkwdkp1W/lp2J99rX0yo9tgJGn3lKQATztIjb5tVtevcBtIdICNWqlq5+E8/Pw==');
 const tar=spawnSync('tar',['-xOzf','-','package/dist/chart.umd.js'],{input:bytes,maxBuffer:8*1024**2,windowsHide:true});assert.equal(tar.status,0);script.unshift(tar.stdout.toString('utf8'));
}
const scripts=script.map((s,i)=>match(s,prev?.scriptDigests[i])),scriptDigests=scripts.map(sha),documentSha256=sha(html),build=sha(JSON.stringify([documentSha256,...scriptDigests]));
if(prev)assert.equal(build,prev.build);
const scopes=form==='explicit'?['document','#saved','#side-events']:form==='chart'?['#primary-canvas','#sibling-canvas','document']:
 form==='transport'?['#transport','#saved','#side-events']:[select?'#chooser':disclosure?'#disclosure':form==='media'?'#player':'#entry-form','#saved','#side-events'];
const lookups={};if(form==='chart')for(const scope of scopes.slice(0,2)){
 const s=JSON.stringify(scope),both='[...document.querySelectorAll('+s+'),...document.querySelector("#parking").content.querySelectorAll('+s+')]';lookups[scope]={node:both+'[0]',count:both+'.length'};
}
const url=prev?.route??'http://workspace.test/controls',urls=scripts.map((_,i)=>new URL('/bundle'+i+'.js',url).href);
const start=performance.now(),browser=await chromium.launch({executablePath:await findBrowser(),headless:true,chromiumSandbox:true,args:purpose==='interference'?['--js-flags=--expose-gc']:[]});
try{
 const ctx=await browser.newContext({serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const capability=await closedProvider({page,context:ctx,html,scripts,url,urls,enabled:on,build,run});
 await ctx.route('**/*',r=>{capability.delivery(r.request());const u=r.request().url(),i=urls.indexOf(u);
  return u===url?r.fulfill({contentType:'text/html;charset=UTF-8',body:html}):i>=0?r.fulfill({contentType:'text/javascript;charset=UTF-8',body:scripts[i]}):r.abort();});
 await page.goto(url);for(const u of urls)await page.addScriptTag({url:u});
 const local=on?measuredSession(await ctx.newCDPSession(page),ref?'reference':'usual-local'):null;
 const probe=local?await localProbe(local,scopes,urls.map((url,i)=>({url,sha256:scriptDigests[i]})),lookups,capability):null;
 const epochId=probe?.binding.epoch??randomUUID(),legacy=ref?null:measuredSession(await ctx.newCDPSession(page),'ordinary-heap');
 let snap=null,profile=probe?.binding.profile??null;
 if(legacy){await legacy.send('HeapProfiler.enable');await legacy.send('Debugger.enable');
  const v=await legacy.send('Browser.getVersion');profile={product:v.product,jsVersion:v.jsVersion,revision:v.revision};
  snap=await collector(legacy,scopes,scriptDigests,lookups,capability);}
 const stages=[],points=[],checkpoints=[],files={},common=[],labels=[],chartIds=[];
 let ready,rootIds,baselineOwners,prior=null;
 async function take(phase,cycle){
  const a=probe?await probe.stage(phase,cycle):null;
  let e=null;if(!ref){e=await snap(dir,phase,cycle);files[e.path]=e.snapshotSha256;
   if(phase==='ready')ready=e;else{const {path,...inv}=e;points.push({phase,cycle,path,epochId});checkpoints.push(inv);}
   if(phase==='baseline'){baselineOwners=e.before.map((v,i)=>({scope:scopes[i],rootId:v.rootId,reason:v.rootReason??null}));rootIds=baselineOwners.map(v=>v.rootId).filter(Number.isSafeInteger);}}
  const b=probe?await probe.stage(phase,cycle):null;
  if(probe){const frame={run,epochId,seq:stages.length,phase,cycle,prior,before:a.owners,after:b.owners,usualHeapSha256:e?.snapshotSha256??null};
   prior=sha(JSON.stringify(frame));stages.push({...frame,digest:prior});}
 }
 async function click(id,ordinary=true){await page.evaluate(async s=>{document.querySelector(s).click();await window.flushActions?.();},id);if(ordinary)common.push(id);}
 const state=()=>page.evaluate(()=>({main:document.querySelectorAll('#main .surface').length,side:document.querySelectorAll('#side .surface').length,
  value:document.querySelector('#primary-value').textContent,other:document.querySelector('#secondary-value').textContent,closed:document.querySelector('#closed').textContent,saved:document.querySelector('#saved-state').textContent}));
 await take('baseline',0);if(disclosure)await click('#choose-'+spec.focus);await click('#open');await click('#exercise');await click('#other');await click('#inspect-attachment');
 const attachment=()=>page.evaluate(()=>document.querySelector('#attachment').textContent),pre={...await state(),attachment:await attachment()};await take('ready',0);
 if(!ref)for(let i=0;i<spec.positive.length;i++)labels.push(await heapId(legacy,'mounted('+i+')'));
 if(purpose==='interference')await page.evaluate(n=>{window.externalWeakTickets=Array.from({length:n},(_,i)=>new WeakRef(window.mounted(i)));},spec.positive.length);
 if(form==='chart')chartIds.push(...await page.evaluate(n=>Array.from({length:n},(_,i)=>window.mounted(i).id),spec.positive.length));
 let action=null;
 if(ref&&spec.mode!=='aa'){
  await click('#release',false);const d=await page.evaluate(()=>({remaining:document.querySelector('#remaining').textContent,completion:document.querySelector('#completion').textContent}));
  action={scope:scopes[0],selector:'#release',region:'#main',...d};
 }
 await click('#inspect-attachment');const beforeClose=await attachment();await click('#close');await page.waitForFunction(()=>document.querySelector('#closed').textContent==='settled');
 const post=[];for(let i=1;i<=4;i++){
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  await click('#saved');await click('#observe');post.push(await state());await take(i===4?'followup':'back',Math.min(i,3));
 }
 let weakPresence=null;if(purpose==='interference'){
  for(let i=0;i<3;i++)await page.evaluate(async()=>{await new Promise(done=>setTimeout(done,0));globalThis.gc();});
  weakPresence=await page.evaluate(()=>window.externalWeakTickets.map(w=>!!w.deref()));
 }
 const behavior=await page.evaluate(()=>window.publicMeasurements?.()??null),registry=form==='chart'?await page.evaluate(ids=>ids.map((id,i)=>({present:!!Chart.instances[id],agrees:Chart.instances[id]===Chart.getChart(canvasAt(i))})),chartIds):null;
 assert.equal(errors.length,0,errors.join('; '));assert.equal(pre.value,'active');assert.equal(pre.attachment,'1');
 const presence=[];if(!ref){const h=JSON.parse(await readFile(join(dir,points.at(-1).path)));const fields=h.snapshot.meta.node_fields,ids=new Set(labels),seen=new Set();
  for(let i=fields.indexOf('id');i<h.nodes.length;i+=fields.length)if(ids.has(h.nodes[i]))seen.add(h.nodes[i]);presence.push(...labels.map(id=>seen.has(id)));}
 const protocol={version:1,epochId,observerRun:run,build,scriptDigests,documentSha256,scopeKeys:scopes,route:page.url(),pre,beforeClose,action,post,common,...(ready?{ready}:{})};
 const obj={'protocol.json':protocol};
 if(legacy)obj['series.json']={schemaVersion:'0.1.0',identity:{kind:'same-isolate',asserted:true,epochId,statement:'Fresh Chromium process in uninterrupted ordinary session.'},rootIds,points,
  selection:{maxGroups:16,maxInstances:64,maxInstancesPerGroup:8},...(baselineOwners.some(o=>!o.rootId)?{baselineOwners}:{}),observerCost:legacy.work.census??null,
  ...([ready,...checkpoints].every(p=>[...p.before,...p.after].every(o=>Array.isArray(o.entries)))?{listenerInventory:{version:1,epochId,profile,authority:'caller-collected-cdp',checkpoints}}:{})};
 const localCost=local?.finish()??null,heapCost=legacy?.finish()??null;
 if(probe)obj['local.json']={version:1,run,arm,observer:capability.header(probe.binding),binding:probe.binding,build,route:page.url(),scopeKeys:scopes,stages,finalDigest:prior,cost:localCost};
 obj['oracle.json']={labels,presence,weakPresence,behavior,chartRegistryIdsLocalOnly:chartIds,registry,pre,post,beforeClose};
 for(const [file,data] of Object.entries(obj)){await save(join(dir,file),data);files[file]=sha(await readFile(join(dir,file)));}
 const memory=await browserMemory(browser),heapBytes=(await Promise.all(Object.keys(files).filter(f=>f.endsWith('.heapsnapshot')).map(f=>stat(join(dir,f))))).reduce((n,f)=>n+f.size,0);
 const receipt={status:'produced',files,run,arm,caseId,epochId,build,profile,route:page.url(),scopeKeys:scopes,heapBytes,heapCount:Object.keys(files).filter(f=>f.endsWith('.heapsnapshot')).length,
  observability:{enabled:on,profileReason:capability.reason(),localChecks:local?.work.census??null,ordinaryChecks:legacy?.work.census??null},localCost,heapCost,browser:memory,nodePeakKiB:process.resourceUsage().maxRSS,ms:Math.round(performance.now()-start),weakPresence,public:{pre,post,beforeClose,behavior,registry}};
 await save(join(dir,'capture.json'),receipt);console.log(caseId,arm,probeSwitch,receipt.heapCount,receipt.ms);
}finally{await browser.close();}
