import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright-core';
import {findBrowser} from '../../src/config.mjs';
import {measuredSession} from '../../src/local-listener-probe.mjs';
import {installLedger} from './ledger.mjs';
import {save} from '../paired-lifecycle/collect.mjs';
import {browserMemory} from '../local-release/resources.mjs';
const b=await chromium.launch({executablePath:await findBrowser(),headless:true,chromiumSandbox:true}),rows=[];
try{
  for(const [shape,n] of [['one-owner',0],['one-owner',32],['one-owner',33],['one-owner',256],['distinct-owners',257],['churn',2050]]){
    const c=await b.newContext(),token=randomUUID();await c.addInitScript(installLedger,token);const p=await c.newPage();
    try{
      await p.goto('data:text/html,<button id="sample">sample</button>');
      const start=performance.now();
      await p.evaluate(({shape,n})=>{
        const owner=document.querySelector('button'),fn=()=>{};
        for(let i=0;i<n;i++){
          if(shape==='churn'){if(i%2)owner.removeEventListener('x',fn);else owner.addEventListener('x',fn);}
          else if(shape==='distinct-owners')document.createElement('span').addEventListener('x',fn);
          else owner.addEventListener('x',function(){});
        }
      },{shape,n});
      const sess=await c.newCDPSession(p),m=measuredSession(sess,'capacity-control'),group='bounded-inventory';
      let verified=null,count=null;
      try{
        const expr='window['+JSON.stringify(token)+']';
        const r=await m.send('Runtime.evaluate',{expression:expr+'(document.querySelector("button"),"sample")',objectGroup:group});
        verified=(await m.send('Runtime.evaluate',{expression:expr+'(null,"sample")',returnByValue:true,objectGroup:group})).result.value;
        if(verified.ok){const reply=await m.send('DOMDebugger.getEventListeners',{objectId:r.result.objectId,depth:1,pierce:false});count=reply.listeners.length;assert.equal(count,verified.keys.length);}
      }finally{await m.send('Runtime.releaseObjectGroup',{objectGroup:group});}
      rows.push({shape,n,verified,count,ms:Math.round(performance.now()-start),cdp:m.finish()});m.close();await sess.detach();
    }finally{await c.close();}
  }
  assert.deepEqual(rows.map(x=>x.verified.ok),[true,true,false,false,false,false]);
  assert.deepEqual(rows.map(x=>x.count),[0,32,null,null,null,null]);
  await save(process.argv[2],{product:b.version(),rows,browserMemory:await browserMemory(b)});
}finally{await b.close();}
