import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {findBrowser} from '../../src/config.mjs';
import {measuredSession} from '../../src/local-listener-probe.mjs';
import {save} from '../paired-lifecycle/collect.mjs';

// Fixed invalid data property. This object can never implement a working callback.
const b=await chromium.launch({executablePath:await findBrowser(),headless:true,chromiumSandbox:true}),rows=[];
try{
  for(const removed of [false,true])for(const inspect of [false,true]){
    const context=await b.newContext({serviceWorkers:'block'}),page=await context.newPage(),errors=[];
    try{
      await page.setContent('<button id="owner">Test</button>');page.on('pageerror',e=>errors.push(e.message));
      await page.evaluate(remove=>{
        const node=document.getElementById('owner'),inert=Object.freeze({handleEvent:null});
        window.siblingCalls=0;node.addEventListener('input',()=>window.siblingCalls++);
        node.addEventListener('input',inert);if(remove)node.removeEventListener('input',inert);
      },removed);
      const client=await context.newCDPSession(page),m=measuredSession(client,'fixed-invalid-control');
      let scalar=null,detail=null;
      if(inspect){
        const group='permanent-data-control';
        try{
          const node=await m.send('Runtime.evaluate',{expression:'document.getElementById("owner")',objectGroup:group});
          const value=await m.send('Runtime.evaluate',{expression:'Object.entries(getEventListeners(document.getElementById("owner"))).flatMap(([type,items])=>items.map(v=>({type,capture:v.useCapture})))',returnByValue:true,includeCommandLineAPI:true,objectGroup:group});
          assert.ok(!value.exceptionDetails);scalar=value.result.value;
          const native=await m.send('DOMDebugger.getEventListeners',{objectId:node.result.objectId,depth:1,pierce:false});
          detail=native.listeners.map(l=>({type:l.type,capture:l.useCapture,originalType:l.originalHandler?.type??null}));
        }finally{await m.send('Runtime.releaseObjectGroup',{objectGroup:group});}
      }
      const before=errors.length;
      const responses=await page.evaluate(()=>{document.getElementById('owner').dispatchEvent(new Event('input'));return window.siblingCalls;});
      await page.evaluate(()=>new Promise(done=>setTimeout(done,0)));
      rows.push({removed,inspect,scalar,detail,responses,errorsBeforeDispatch:before,dispatchErrors:errors.slice(before),cost:m.finish()});m.close();await client.detach();
    }finally{await context.close();}
  }
  await save(process.argv[2],{product:b.version(),rows,meaning:'The permanently invalid object cannot become callable. Actual dispatch and a real removal provide independent controls for the two observer inventories. This measures a diagnostic limitation on a local page.'});
  console.log(rows.map(r=>[r.removed,r.inspect,r.scalar?.length,r.detail?.length,r.responses,r.dispatchErrors.length]));
}finally{await b.close();}
