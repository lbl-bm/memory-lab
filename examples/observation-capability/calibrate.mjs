import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {findBrowser} from '../../src/config.mjs';
import {measuredSession} from '../../src/local-listener-probe.mjs';
import {save} from '../paired-lifecycle/collect.mjs';
import {browserMemory} from '../local-release/resources.mjs';

const out=resolve(process.argv[2]);
await mkdir(dirname(out),{recursive:true});
const browser=await chromium.launch({executablePath:await findBrowser(),headless:true,chromiumSandbox:true});
const cases=[];
let version;
try {
  for(const listener of ['function','stable-accessor']) {
    for(const on of [false,true]){
      const context=await browser.newContext({serviceWorkers:'block'});
      try{
        const page=await context.newPage();
        await page.setContent('<button id="control">Control</button>');
        await page.evaluate(kind=>{
          const target=document.getElementById('control');
          const counts={getter:0,business:0,sibling:0,adds:0,removes:0,dispatches:0};
          function business(){counts.business++;}
          const fixed=kind==='function'?business:
            Object.defineProperty({},'handleEvent',{get(){counts.getter++;return business;}});
          target.addEventListener('click',fixed);counts.adds++;
          target.addEventListener('click',function sibling(){counts.sibling++;});counts.adds++;
          window.readCounts=()=>({...counts});
          window.activate=()=>{counts.dispatches++;target.click();};
        },listener);
        const session=await context.newCDPSession(page), m=measuredSession(session,'calibration');
        const reads=()=>page.evaluate(()=>window.readCounts());
        const group='calibration',timeline=[{point:'after-add',counts:await reads()}];
        let commandLine=null,protocol=null,groupsOpened=0,groupsReleased=0;
        try{
          const {product,jsVersion,revision}=await m.send('Browser.getVersion');
          version={product,jsVersion,revision};
          if(on){
            groupsOpened++;
            const h=await m.send('Runtime.evaluate',{expression:'document.getElementById("control")',objectGroup:group});
            const command=await m.send('Runtime.evaluate',{expression:'Object.entries(getEventListeners(document.getElementById("control"))).flatMap(([type, items])=>items.map(x=>({type,capture:x.useCapture})))',includeCommandLineAPI:true,returnByValue:true,objectGroup:group});
            assert.ok(!command.exceptionDetails);
            commandLine=command.result.value;
            timeline.push({point:'after-command-line',counts:await reads()});
            const reply=await m.send('DOMDebugger.getEventListeners',{objectId:h.result.objectId,depth:1,pierce:false});
            protocol=reply.listeners.map(i=>({type:i.type,capture:i.useCapture,originalType:i.originalHandler?.type??null}));
          }
          timeline.push({point:'after-protocol-or-off',counts:await reads()});
        }finally{if(groupsOpened){await m.send('Runtime.releaseObjectGroup',{objectGroup:group});groupsReleased++;}}
        await page.evaluate(()=>window.activate());
        timeline.push({point:'after-real-click',counts:await reads()});
        const last=timeline.at(-1).counts;
        assert.deepEqual([last.business,last.sibling,last.adds,last.removes,last.dispatches],[1,1,2,0,1]);
        const metrics=m.finish();m.close();await session.detach();
        cases.push({listener,on,groupsOpened,groupsReleased,commandLine,protocol,timeline,metrics});
      }finally{await context.close();}
    }
  }
  const objects=cases.filter(c=>c.listener==='stable-accessor');
  const get=(c,p)=>c.timeline.find(t=>t.point===p).counts.getter;
  assert.equal(get(objects[0],'after-add'),get(objects[0],'after-protocol-or-off'));
  assert.ok(get(objects[1],'after-command-line')>get(objects[1],'after-add'));
  assert.ok(get(objects[1],'after-protocol-or-off')>get(objects[1],'after-command-line'));
  await save(out,{version,node:process.version,cases,browserMemory:await browserMemory(browser),
    boundary:'Closed local page. An accessor with a fixed callable value and a same-node function receive exactly one native click. The two debugger surfaces execute the accessor before dispatch. Membership changing with a getter was not exercised. Counts do not certify completeness.'});
  console.log(version.product,objects.map(o=>o.timeline.map(t=>t.counts.getter)));
}finally{await browser.close();}
