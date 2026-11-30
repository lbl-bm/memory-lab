import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {randomUUID,createHash} from 'node:crypto';
import {mkdir,readFile,stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {findBrowser} from '../../src/config.mjs';
import {installWorkflow} from './workload.mjs';
import {installExplicit} from './explicit-workflow.mjs';
import {sha,save,heapId,collector} from './collect.mjs';
const planBytes=await readFile(new URL('plan.json',import.meta.url)),plan=JSON.parse(planBytes);
const [outArg,part,offset='0']=process.argv.slice(2);
if(part==='confirmation')plan.cases=JSON.parse(await readFile(new URL('confirmation-plan.json',import.meta.url))).cases;
if(!outArg||!['development','held-out','confirmation'].includes(part)||!['0','1'].includes(offset))throw Error('Usage: capture.mjs NEW_DIRECTORY development|held-out 0|1');
const out=resolve(outArg);await mkdir(out);
const cache=resolve('../memory-lab-retention-quality/runs/quality-assets');
const releases={
  'map':['ol-10.10.0','dist/ol.js','tLPKn6zl+6uWdPufYlqG/lQzuVUTVmfwahQqVr5+wZNyZecyAtIhMTyOtKpu7ooNDLY2sEjKZNXw9HL+sOjC1A=='],
  'map-fixed':['ol-10.11.0','dist/ol.js','OJ+lrx7kx/1O7Xx18Ff9QkVnwZIEL0OuhJQSy2sYgzzDvyZ2qHvuZEGAajbSstUyBwaS1OtQ4RWnY84tRMDdqg=='],
  'vue':['vue-2.7.16','dist/vue.min.js','4gCtFXaAA3zYZdTp5s4Hl2sozuySsgz4jy1EnpBHNfpMa9dK1ZCG7viqBPCwXtmgc8nHqUsAu3G4gtmXkkY3Sw=='],
  'choices':['choices.js-3.0.3','assets/scripts/dist/choices.min.js','kR6fR7mkYK+fEZo/6zfkVOiuxyAKUbRsx4tI3pWnIw6bYCgPRt2kunsE5DdkIDtwMvIz9+rB7itNCgiqxMDngg==']};
async function asset(k){
  const [file,member,expected]=releases[k],bytes=await readFile(join(cache,file+'.tgz'));
  assert.equal(createHash('sha512').update(bytes).digest('base64'),expected);
  const p=spawnSync('tar',['-xOzf','-','package/'+member],{input:bytes,maxBuffer:16*1024**2,windowsHide:true});assert.equal(p.status,0);
  return p.stdout.toString('utf8');
}
const assets={};for(const k of Object.keys(releases))assets[k]=await asset(k);
const html=await readFile(new URL('workflow.html',import.meta.url),'utf8'), driver='('+(part==='confirmation'?installExplicit:installWorkflow).toString()+')();';
const executablePath=await findBrowser(),scopeKeys=['document','#saved','#side-events'];
async function arm(spec,which,folder){
  await mkdir(folder);const start=performance.now(),reference=which==='reference';
  const browser=await chromium.launch({executablePath,headless:true,chromiumSandbox:true});
  try{
    const ctx=await browser.newContext({serviceWorkers:'block'}),page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
    const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
    await cdp.send('HeapProfiler.enable');await cdp.send('Debugger.enable');
    const version=await cdp.send('Browser.getVersion'),profile={product:version.product,jsVersion:version.jsVersion,revision:version.revision};
    const {mode,family}=spec,settings={family:family.startsWith('map')?'map':family,
      second:mode==='second',side:mode==='side',saved:mode==='saved',ambiguous:mode==='ambiguous',
      deferred:mode==='pending',clean:mode==='clean',mounted:mode==='mounted',...(part==='confirmation'?{background:mode==='background'}:{})};
    const paths=family.startsWith('map')?[family]:family==='select'?['vue','choices']:[];
    const scripts=[...paths.map(k=>assets[k]),'window.settings='+JSON.stringify(settings)+';',driver+(reference&&mode==='build-mismatch'?'\n/* alternate packaging */':'')];
    const scriptDigests=scripts.map(sha),build=sha(JSON.stringify([sha(html),...scriptDigests]));
    const url='http://workspace.test/'+(reference&&mode==='route-mismatch'?'other':'workspace');
    const urls=scripts.map((_,i)=>new URL('/bundle'+i+'.js',url).href);
    await ctx.route('**/*',r=>{
      const u=r.request().url(),i=urls.indexOf(u);
      if(u===url)return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(i>=0)return r.fulfill({contentType:'text/javascript; charset=utf-8',body:scripts[i]});
      return r.abort();
    });
    await page.goto(url);for(const u of urls)await page.addScriptTag({url:u});
    const snap=await collector(cdp,scopeKeys,scriptDigests), epochId=randomUUID(),points=[],checkpoints=[],files={},common=[];
    async function take(phase,cycle){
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
    const labels=[];for(let i=0;i<spec.positive.length;i++)labels.push(await heapId(cdp,'mounted('+i+')'));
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
    const follow=JSON.parse(await readFile(join(folder,points.at(-1).path),'utf8'));
    const fields=follow.snapshot.meta.node_fields,slot=fields.indexOf('id'),wanted=new Set(labels),found=new Set();
    for(let i=slot;i<follow.nodes.length;i+=fields.length)if(wanted.has(follow.nodes[i]))found.add(follow.nodes[i]);
    const presence=labels.map(id=>found.has(id)),series={schemaVersion:'0.1.0',identity:{kind:'same-isolate',asserted:true,epochId,statement:'One fresh browser process and an uninterrupted CDP session.'},
      rootIds,points,selection:plan.selection,listenerInventory:{version:1,authority:'caller-collected-cdp',epochId,profile,checkpoints}};
    const protocol={version:1,build,documentSha256:sha(html),scriptDigests,route:page.url(),epochId,scopeKeys,common,pre,beforeClose,post,action,ready};
    assert.deepEqual(pageErrors,[],'Uncaught error during the public workflow');
    assert.equal(pre.value,settings.family==='map'?'3':settings.family==='select'?'two':'active','Ordinary activity did not produce its public result');
    const oracle={labels,presence,publicBefore:pre,publicAfter:post,ms:Math.round(performance.now()-start)};
    for(const [name,obj] of Object.entries({'series.json':series,'protocol.json':protocol,'oracle.json':oracle})){
      await save(join(folder,name),obj);files[name]=sha(await readFile(join(folder,name)));
    }
    const sizes=await Promise.all(Object.keys(files).filter(k=>k.endsWith('.heapsnapshot')).map(k=>stat(join(folder,k))));
    return {files,ms:oracle.ms,bytes:sizes.reduce((n,v)=>n+v.size,0),profile,presence,shape:pre,post:post.at(-1)};
  }finally{await browser.close();}
}
const freeze={planSha256:sha(planBytes),...(part==='confirmation'?{confirmationPlanSha256:sha(await readFile(new URL('confirmation-plan.json',import.meta.url)))}:{}),node:process.version,part,orderOffset:Number(offset),cases:[]};
for(const [j,s] of plan.cases.filter(c=>c.split===part&&(!process.argv[5]||c.id===process.argv[5])).entries()){
  const dir=join(out,s.id);await mkdir(dir);
  const rec={id:s.id,arms:{}};freeze.cases.push(rec);
  try{
    for(const k of (j+Number(offset))%2?['reference','usual']:['usual','reference'])rec.arms[k]=await arm(s,k,join(dir,k));
    const pair={version:1,operation:{selector:'#release',region:'#main',scope:'document'},arms:{}};
    for(const k of ['usual','reference'])pair.arms[k]={series:k+'/series.json',seriesSha256:rec.arms[k].files['series.json'],protocol:k+'/protocol.json',protocolSha256:rec.arms[k].files['protocol.json']};
    await save(join(dir,'pair.json'),pair);rec.pairSha256=sha(await readFile(join(dir,'pair.json')));
    rec.status=['usual','reference'].every(k=>JSON.stringify(rec.arms[k].presence)===JSON.stringify(k==='usual'?s.expectedUsual:s.expectedReference))?'frozen':'oracle-disagreement';
  }catch(e){rec.status='capture-failed';rec.error=e.stack;}
  console.log(s.id,rec.status,rec.error??'');
}
await save(join(out,'freeze.json'),freeze);
