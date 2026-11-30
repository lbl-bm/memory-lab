import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {createHash,randomUUID} from 'node:crypto';
import {openSync,writeSync,closeSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {findBrowser} from '../../src/config.mjs';
import {installWorkload} from '../offline-paths/workloads.mjs';
import {installQueue} from './workloads.mjs';

if(!process.argv[2])throw Error('Usage: capture.mjs NEW_DIRECTORY [LOCAL_VUE_TARBALL]');
const dest=resolve(process.argv[2]), planBytes=await readFile(new URL('plan.json',import.meta.url)),plan=JSON.parse(planBytes);
const sha=b=>createHash('sha256').update(b).digest('hex');
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const asset=await readFile(resolve(process.argv[3]??'../memory-lab-retention-quality/runs/quality-assets/vue-2.7.16.tgz'));
assert.equal(createHash('sha512').update(asset).digest('base64'),'4gCtFXaAA3zYZdTp5s4Hl2sozuySsgz4jy1EnpBHNfpMa9dK1ZCG7viqBPCwXtmgc8nHqUsAu3G4gtmXkkY3Sw==');
const vue=spawnSync('tar',['-xOzf','-','package/dist/vue.min.js'],{input:asset,windowsHide:true,maxBuffer:2**20});assert.equal(vue.status,0);
await mkdir(dest);
const browser=await chromium.launch({executablePath:await findBrowser(),chromiumSandbox:true,headless:true});
const manifest={planSha256:sha(planBytes),browser:browser.version(),node:process.version,vueSha256:sha(vue.stdout),cases:[]};
async function capture(spec){
  const dir=join(dest,spec.id);await mkdir(dir);
  const context=await browser.newContext({serviceWorkers:'block'});await context.route('**/*',r=>r.abort());
  try{
    const page=await context.newPage();await page.setContent('<!doctype html><html><body></body></html>');
    const original=!!spec.source,vueBus=spec.form==='original-vue-port',ring=spec.form==='port-record-ring';
    if(vueBus)await page.addScriptTag({content:vue.stdout.toString('utf8')});
    if(original)await page.evaluate(installWorkload,{form:vueBus?'vue-port':'frame',mode:spec.policy});
    else await page.evaluate(installQueue,ring);
    const cdp=await context.newCDPSession(page);await cdp.send('HeapProfiler.enable');
    const epochId=randomUUID(),files={},cost=[],stages=[],actions=[],points=[];
    let labels,rootIds,response={primary:[],secondary:[]},next=0,logical=[],secondaryKeys=[];
    const started=performance.now();
    async function ids(expression){
      const group='post-snapshot-transient';
      try{
        const x=await cdp.send('Runtime.evaluate',{expression,objectGroup:group});
        if(x.exceptionDetails||!x.result.objectId)throw Error('Missing transient list');
        const props=await cdp.send('Runtime.getProperties',{objectId:x.result.objectId,ownProperties:true});
        return await Promise.all(props.result.filter(p=>/^\d+$/.test(p.name)).sort((a,b)=>Number(a.name)-Number(b.name)).map(async p=>{
          if(!p.value?.objectId)return null;
          const value=Number((await cdp.send('HeapProfiler.getHeapObjectId',{objectId:p.value.objectId})).heapSnapshotObjectId);
          assert.ok(Number.isSafeInteger(value)&&value>0);return value;
        }));
      }finally{await cdp.send('Runtime.releaseObjectGroup',{objectGroup:group});}
    }
    async function heap(file){
      const t=performance.now();await cdp.send('HeapProfiler.collectGarbage');const g=performance.now();
      const path=file+'.heapsnapshot',fd=openSync(join(dir,path),'wx'),chunk=({chunk})=>writeSync(fd,chunk);
      cdp.on('HeapProfiler.addHeapSnapshotChunk',chunk);
      try{await cdp.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});}finally{cdp.off('HeapProfiler.addHeapSnapshotChunk',chunk);closeSync(fd);}
      const collected=performance.now(),bytes=await readFile(join(dir,path));files[path]=sha(bytes);
      cost.push({file:path,bytes:bytes.length,gcMs:Math.round(g-t),snapshotMs:Math.round(collected-g),hashMs:Math.round(performance.now()-collected)});
      return path;
    }
    async function stage(file,step){
      const start=performance.now();let layout,objects;
      if(original){
        layout=[response.primary.flatMap((v,i)=>v?[i+1]:[])];
        const expr=vueBus?'qualityWorkspace.bus._events.pulse':'qualityWorkspace.slots';
        objects=await ids('(()=>{const a='+expr+';return [a??null,...(a??[]).flatMap(cb=>[cb,cb])]})()');
      }else{layout=await page.evaluate(()=>qualityLayout());objects=await ids('qualityObjects()');}
      const owners=layout.map(keys=>({collection:objects.shift(),members:keys.map(key=>({key,member:objects.shift(),callback:objects.shift()}))}));
      assert.equal(objects.length,0);
      for(const [i,o] of owners.entries()){
        const hit=i?response.secondary:response.primary;
        assert.deepEqual(o.members.map(v=>v.key).sort((a,b)=>a-b),hit.flatMap((v,k)=>v?[k+1]:[]));
        assert.ok(o.members.every(v=>v.member&&v.callback));
      }
      stages.push({file,step,owners,response});cost.at(-1).oracleMs=Math.round(performance.now()-start);
    }
    async function present(file){
      const h=JSON.parse(await readFile(join(dir,file),'utf8')),f=h.snapshot.meta.node_fields,seen=new Set();
      for(let i=f.indexOf('id');i<h.nodes.length;i+=f.length)if(labels.includes(h.nodes[i]))seen.add(h.nodes[i]);
      return labels.map(id=>seen.has(id));
    }
    const baseline=await heap('base');rootIds=await ids(original?'[qualityWorkspace]':'[qualityWorkspace,qualityKeeper]');
    await stage(baseline,0);points.push({phase:'baseline',cycle:0,path:baseline,epochId});
    let prefix,shortHealth,quiet;
    const tails=[8,11,14,17];
    for(let step=1;step<=17;step++){
      const before=logical.slice();
      const n=spec.policy==='selective'&&step===1?2:spec.policy==='batches'&&step>10?2:1;
      if(original)await page.evaluate(()=>qualityMount());else await page.evaluate(n=>qualityMount(n),n);
      if(step===1){
        await heap('mounted');
        labels=await ids('['+spec.positive.map((_,i)=>'qualityMounted('+i+')').join(',')+']');
      }
      if(original){
        response={primary:await page.evaluate(()=>qualityClose()),secondary:[]};
        logical=response.primary.flatMap((v,i)=>v?[i+1]:[]);
      }else{
        const newKeys=Array.from({length:n},()=>++next),victims=[];
        const pin=['stuck','reserved','rebind'].includes(spec.policy)?1:spec.policy==='selective'?2:null;
        logical.push(...newKeys);
        while(logical.length>10){const i=logical.findIndex(k=>k!==pin);victims.push(logical.splice(i,1)[0]);}
        const move=spec.policy==='secondary'&&victims.includes(1)?1:0;if(move)secondaryKeys.push(move);
        const change=spec.policy==='rebind'&&step===17?1:0;
        await page.evaluate(v=>qualityCommit(...v),[victims,move,change,spec.policy==='batches']);
        response=await page.evaluate(()=>qualityPulse());
        assert.deepEqual(response.primary.flatMap((v,i)=>v?[i+1]:[]),logical.slice().sort((a,b)=>a-b));
        assert.deepEqual(response.secondary.flatMap((v,i)=>v?[i+1]:[]),secondaryKeys);
      }
      actions.push({step,entered:logical.filter(v=>!before.includes(v)),left:before.filter(v=>!logical.includes(v)),size:logical.length});
      if(step<=5||tails.includes(step)){
        const f=await heap('step-'+step);await stage(f,step);
        points.push({phase:'back',cycle:points.length,path:f,epochId});
      }
      if(step===5){
        response=original?{primary:await page.evaluate(()=>qualityFollowup()),secondary:[]}:await page.evaluate(()=>qualityPulse());
        quiet=await heap('quiet-5');await stage(quiet,5);shortHealth=await present(quiet);
        prefix=[...points,{phase:'followup',cycle:5,path:quiet,epochId}];
        points.push({phase:'back',cycle:6,path:quiet,epochId});
      }
    }
    response=original?{primary:await page.evaluate(()=>qualityFollowup()),secondary:[]}:await page.evaluate(()=>qualityPulse());
    const final=await heap('quiet-17');await stage(final,17);points.push({phase:'followup',cycle:10,path:final,epochId});
    const fullHealth=await present(final);
    assert.deepEqual(shortHealth,spec.prefixPresence);assert.deepEqual(fullHealth,spec.fullPresence);
    const identity={kind:'same-isolate',asserted:true,epochId,statement:'One fresh browser context and uninterrupted CDP session; serial checkpoints.'};
    for(const [h,list] of [['prefix',prefix],['full',points]])await save(join(dir,h+'.json'),{schemaVersion:'0.1.0',identity,rootIds,points:list,selection:plan.budgets.selection});
    await save(join(dir,'oracle.json'),{labels,presence:{prefix:shortHealth,full:fullHealth},actions,stages,cost,totalMs:Math.round(performance.now()-started)});
    for(const f of ['prefix.json','full.json','oracle.json'])files[f]=sha(await readFile(join(dir,f)));
    return {id:spec.id,status:'frozen',files};
  }finally{await context.close();}
}
try{
  for(const s of plan.cases){try{manifest.cases.push(await capture(s));}catch(e){manifest.cases.push({id:s.id,status:'capture-failed',reason:String(e.stack)});}
    console.log(s.id,manifest.cases.at(-1).status,manifest.cases.at(-1).reason??'');}
}finally{await browser.close();}
await save(join(dest,'freeze.json'),manifest);
if(manifest.cases.some(c=>c.status!=='frozen'))process.exitCode=1;
