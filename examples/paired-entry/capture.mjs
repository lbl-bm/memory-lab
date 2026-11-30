import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {randomUUID,createHash} from 'node:crypto';
import {mkdir,readFile,stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {findBrowser} from '../../src/config.mjs';
import {install} from './workflow.mjs';
import {sha,save,heapId,collector} from '../paired-lifecycle/collect.mjs';
const planBytes=await readFile(new URL('plan.json',import.meta.url)),plan=JSON.parse(planBytes);
const [outArg,order='0',kind='capture',only]=process.argv.slice(2);
if(!outArg||!['0','1'].includes(order)||!['capture','smoke'].includes(kind))throw Error('Usage: capture.mjs NEW_OUTPUT 0|1 capture|smoke [case]');
const out=resolve(outArg);await mkdir(out);
const packageBytes=await readFile(resolve('runs/assets/chart.js-4.5.1.tgz'));
assert.equal(createHash('sha512').update(packageBytes).digest('base64'),'GIjfiT9dbmHRiYi6Nl2yFCq7kkwdkp1W/lp2J99rX0yo9tgJGn3lKQATztIjb5tVtevcBtIdICNWqlq5+E8/Pw==');
const unpack=spawnSync('tar',['-xOzf','-','package/dist/chart.umd.js'],{input:packageBytes,maxBuffer:8*1024**2,windowsHide:true});assert.equal(unpack.status,0);
const chart=unpack.stdout.toString('utf8'),html=await readFile(new URL('workflow.html',import.meta.url),'utf8');
const driver='('+install.toString()+')();',executablePath=await findBrowser();
async function arm(spec,which,folder){
  await mkdir(folder);const start=performance.now(),reference=which==='reference';
  const browser=await chromium.launch({executablePath,headless:true,chromiumSandbox:true});
  try{
    const ctx=await browser.newContext({serviceWorkers:'block'}),page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
    const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
    await cdp.send('HeapProfiler.enable');await cdp.send('Debugger.enable');
    const version=await cdp.send('Browser.getVersion'),profile={product:version.product,jsVersion:version.jsVersion,revision:version.revision};
    const mode=spec.mode,form=spec.id.startsWith('C')?'chart':'transport',settings={form,mode};
    const scopeKeys=form==='chart'?['#primary-canvas','#sibling-canvas','document']:['#transport','#saved','#side-events'];
    const lookups={};
    if(form==='chart')for(const scope of scopeKeys.filter(k=>k!=='document')){
      const sel=JSON.stringify(scope),both='[...document.querySelectorAll('+sel+'),...document.querySelector("#parking").content.querySelectorAll('+sel+')]';
      lookups[scope]={node:both+'[0]',count:both+'.length'};
    }
    const scripts=[...(form==='chart'?[chart]:[]),'window.settings='+JSON.stringify(settings)+';',driver];
    const scriptDigests=scripts.map(sha),build=sha(JSON.stringify([sha(html),...scriptDigests]));
    const url='http://workspace.test/dashboard';
    const urls=scripts.map((_,i)=>new URL('/bundle'+i+'.js',url).href);
    await ctx.route('**/*',r=>{
      const u=r.request().url(),i=urls.indexOf(u);
      if(u===url)return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(i>=0)return r.fulfill({contentType:'text/javascript; charset=utf-8',body:scripts[i]});
      return r.abort();
    });
    await page.goto(url);for(const u of urls)await page.addScriptTag({url:u});
    const snap=await collector(cdp,scopeKeys,scriptDigests,lookups), epochId=randomUUID(),points=[],checkpoints=[],files={},common=[];
    async function take(phase,cycle){
      if(kind==='smoke')return {before:[]};
      const entry=await snap(folder,phase,cycle);files[entry.path]=entry.snapshotSha256;
      if(phase!=='ready'){const {path,...inventory}=entry;points.push({phase,cycle,path,epochId});checkpoints.push(inventory);}
      return entry;
    }
    async function click(selector,ordinary=true){await page.evaluate(s=>document.querySelector(s).click(),selector);if(ordinary)common.push(selector);}
    const state=()=>page.evaluate(()=>({main:document.querySelectorAll('#main .surface').length,side:document.querySelectorAll('#side .surface').length,
      value:document.querySelector('#primary-value').textContent,other:document.querySelector('#secondary-value').textContent,
      closed:document.querySelector('#closed').textContent,saved:document.querySelector('#saved-state').textContent}));
    const baseline=await take('baseline',0),rootIds=baseline.before.map(x=>x.rootId);
    await click('#open');await click('#exercise');await click('#other');await click('#inspect-attachment');
    const inspect=()=>page.evaluate(()=>document.querySelector('#attachment').textContent);
    const pre={...await state(),attachment:await inspect()},ready=await take('ready',0);
    const labels=[];if(kind!=='smoke')for(let i=0;i<spec.positive.length;i++)labels.push(await heapId(cdp,'mounted('+i+')'));
    // Primitive registry keys never enter the series, public action descriptor, or ranking process.
    const chartIds=form==='chart'?await page.evaluate(n=>Array.from({length:n},(_,i)=>window.mounted(i).id),spec.positive.length):[];
    let action=null;
    if(reference){
      const selector=mode==='wrong'?'#other-action':'#release';await click(selector,false);
      const result=await page.evaluate(()=>({completion:document.querySelector('#completion').textContent,
        remaining:document.querySelector('#remaining').textContent,root:document.querySelector('#main')?.id}));
      action={selector,scope:scopeKeys[0],region:'#'+result.root,completion:result.completion,remaining:result.remaining};
    }
    await click('#inspect-attachment');const beforeClose=await inspect();
    await click('#close');await page.waitForFunction(()=>document.querySelector('#closed').textContent==='settled');
    const post=[];
    for(let i=1;i<=4;i++){
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      await click('#saved');await click('#observe');post.push(await state());
      await take(i===4?'followup':'back',Math.min(i,3));
    }
    const behavior=await page.evaluate(()=>publicMeasurements());
    const registry=form==='chart'?await page.evaluate(ids=>ids.map((id,i)=>{
      const canvas=canvasAt(i),item=Chart.instances[id];return {registered:!!item,sameCanvas:item?item.canvas===canvas:false,
        getChartAgrees:Chart.getChart(canvas)===item,connected:canvas.isConnected};
    }),chartIds):[];
    assert.equal(pre.value,'active');assert.equal(behavior.pre[0].changed,true);assert.deepEqual(pageErrors,[]);
    if(form==='chart') {
      assert.equal(await page.evaluate(()=>Chart.version),'4.5.1');
      assert.ok(behavior.pre[0].before.ink>0&&behavior.pre[0].after.ink>0&&behavior.pre[0].before.hash!==behavior.pre[0].after.hash);
      assert.deepEqual(registry.map(v=>v.registered),reference?spec.reference:spec.ordinary);
      assert.ok(registry.every(v=>v.getChartAgrees&&(!v.registered||v.sameCanvas)));
      if(mode==='reversible')assert.ok(behavior.remount.length===1&&behavior.remount.every(v=>v.wasDetached&&v.sameChart&&v.sameCanvas&&v.changed));
      if(mode==='sibling')assert.ok(behavior.sibling.length===4&&behavior.sibling.every(v=>v.changed));
    }
    if(mode==='same-owner')assert.ok(behavior.sibling.length===4&&behavior.sibling.every(v=>v.changed));
    if(mode==='saved')assert.equal(post.at(-1).saved,'available');
    if(kind==='smoke')return {pre,post:post.at(-1),behavior,registry,chartIds,action,scopeKeys};
    const follow=JSON.parse(await readFile(join(folder,points.at(-1).path),'utf8'));
    const fields=follow.snapshot.meta.node_fields,slot=fields.indexOf('id'),wanted=new Set(labels),found=new Set();
    for(let i=slot;i<follow.nodes.length;i+=fields.length)if(wanted.has(follow.nodes[i]))found.add(follow.nodes[i]);
    const presence=labels.map(id=>found.has(id)),series={schemaVersion:'0.1.0',identity:{kind:'same-isolate',asserted:true,epochId,statement:'One fresh browser process and an uninterrupted CDP session.'},
      rootIds,points,selection:{maxGroups:16,maxInstancesPerGroup:8,maxInstances:64},listenerInventory:{version:1,authority:'caller-collected-cdp',epochId,profile,checkpoints}};
    const protocol={version:1,build,documentSha256:sha(html),scriptDigests,route:page.url(),epochId,scopeKeys,common,pre,beforeClose,post,action,ready};
    assert.deepEqual(pageErrors,[],'Uncaught error during the public workflow');

    const oracle={labels,presence,behavior,chartRegistryIdsLocalOnly:chartIds,registry,publicBefore:pre,publicAfter:post,ms:Math.round(performance.now()-start)};
    for(const [name,obj] of Object.entries({'series.json':series,'protocol.json':protocol,'oracle.json':oracle})){
      await save(join(folder,name),obj);files[name]=sha(await readFile(join(folder,name)));
    }
    const sizes=await Promise.all(Object.keys(files).filter(k=>k.endsWith('.heapsnapshot')).map(k=>stat(join(folder,k))));
    return {files,scopeKeys,behavior,registry,ms:oracle.ms,bytes:sizes.reduce((n,v)=>n+v.size,0),profile,presence,shape:pre,post:post.at(-1)};
  }finally{await browser.close();}
}
const freeze={planSha256:sha(planBytes),node:process.version,chartVersion:'4.5.1',chromium:executablePath,orderOffset:Number(order),kind,cases:[]};
for(const [j,s] of plan.frozenNew.entries()){
 if(only&&s.id!==only)continue;
 const dir=join(out,s.id);await mkdir(dir);const rec={id:s.id,arms:{}};freeze.cases.push(rec);
 try{
  for(const k of (j+Number(order))%2?['reference','usual']:['usual','reference'])rec.arms[k]=await arm(s,k,join(dir,k));
  if(kind==='capture'){
    const pair={version:1,operation:{selector:'#release',region:'#main',scope:rec.arms.usual.scopeKeys[0]},arms:{}};
    for(const k of ['usual','reference'])pair.arms[k]={series:k+'/series.json',seriesSha256:rec.arms[k].files['series.json'],protocol:k+'/protocol.json',protocolSha256:rec.arms[k].files['protocol.json']};
    await save(join(dir,'pair.json'),pair);rec.pairSha256=sha(await readFile(join(dir,'pair.json')));
    rec.status=['usual','reference'].every(k=>JSON.stringify(rec.arms[k].presence)===JSON.stringify(k==='usual'?s.ordinary:s.reference))?'frozen':'oracle-disagreement';
  }else rec.status='public-check-passed';
 }catch(error){rec.status='capture-failed';rec.error=error.stack;}
 console.log(rec.id,rec.status,rec.error??'');
}
await save(join(out,'freeze.json'),freeze);
if(freeze.cases.some(c=>!['frozen','public-check-passed'].includes(c.status)))process.exitCode=1;
