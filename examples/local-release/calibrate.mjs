import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {findBrowser} from '../../src/config.mjs';
import {localProbe,measuredSession} from '../../src/local-listener-probe.mjs';
import {browserMemory} from './resources.mjs';
const out=resolve(process.argv[2]);await mkdir(out);
const cases=[];
for(const n of [0,8,32,33,256,2048]){
 const browser=await chromium.launch({executablePath:await findBrowser(),headless:true,chromiumSandbox:true});
 try{
  const p=await browser.newPage();await p.setContent('<button id="fixture">Click</button><output id="v"></output>');
  await p.evaluate(n=>{const target=document.querySelector('#fixture');globalThis.hits=0;for(let i=0;i<n;i++)target.addEventListener('click',()=>{globalThis.hits++;});},n);
  const s=await p.context().newCDPSession(p),cdp=measuredSession(s,'reference'),probe=await localProbe(cdp,['#fixture'],[]);
  const tick=performance.now(),a=await probe.stage('ready',0),ms=performance.now()-tick;
  await p.locator('#fixture').click();const responded=await p.evaluate(()=>globalThis.hits);
  assert.equal(responded,n);const o=a.owners[0];assert.equal(o.count,n);assert.equal(o.complete,n<=32);assert.equal(o.rows.length,n<=32?n:0);
  const costs=cdp.finish();assert.equal(costs.listenerRows,n<=32?n:0);assert.equal(costs.enumerationRows,n);assert.ok(!Object.keys(costs.byMethod).some(k=>k.startsWith('HeapProfiler')));
  cases.push({expected:n,responded,complete:o.complete,reason:o.reason??null,emitted:o.rows.length,probeMs:ms,costs,browser:await browserMemory(browser)});
  cdp.close();await s.detach();
 }finally{await browser.close();}
}
await writeFile(join(out,'results.json'),JSON.stringify({cases},null,2)+'\n',{flag:'wx'});console.log(cases.map(c=>[c.expected,c.complete,c.costs.calls,c.costs.listenerRows,c.costs.responseBytes]));
