import { chromium } from 'playwright-core';
import { mkdtempSync,readFileSync,existsSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { offline,dispose,read } from './offline.mjs';
import { findBrowser } from '../../src/config.mjs';
import { stage } from './hosts.mjs';
import assert from 'node:assert/strict';

const dir=mkdtempSync(resolve('runs','route-smoke-'));
console.log(dir);
stage(dir,'H03');
process.env.ROUTE_BATCH=dir;
process.env.ROUTE_HEAP='yes';
const {capture,terminal}=await import('./capture.mjs');
try {
  const browser=await chromium.launch({executablePath:await findBrowser(),chromiumSandbox:true,headless:true,
    args:['--enable-automation','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
  try {
    const page=await browser.newPage();
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    await page.addScriptTag({content:readFileSync(join(dir,'src/resource-observer.mjs'),'utf8')+
      '\nglobalThis.probe={observer:installResourceObserver({registry:{sites:[]},epochId:"test"})};',type:'module'});
    await capture(cdp,'A','on-1');
    await page.evaluate(()=>{
      class Witness { tick() {} }
      const live=new Witness(),released=new Witness();
      globalThis.__mlRouteRefs=[new WeakRef(live),new WeakRef(released)];
      setInterval(live.tick.bind(live),500);
      const h=setInterval(released.tick.bind(released),500);
      clearInterval(h);
      globalThis.element=document.body.appendChild(document.createElement('p'));
    });
    await capture(cdp,'B');
    await page.evaluate(()=>element.remove());
    await cdp.send('HeapProfiler.collectGarbage');
    await capture(cdp,'F');
    assert.deepEqual(await page.evaluate(()=>__mlRouteRefs.map(x=>!!x.deref())),[true,false]);
    await terminal(cdp);
  } finally { await browser.close(); }
  const {detection,query}=offline(dir,'on-1');
  console.log(detection,query);
  const meta=read(join(dir,'sidecars/on-1/capture.json'));
  const {slots,nodes}=read(join(dir,'sidecars/on-1/query.json'));
  const [a,b]=slots;
  assert.equal(detection.status,'ok');
  assert.ok(detection.groups>=1 && !detection.displayError);
  assert.equal(b.id,null);
  assert.ok(a.complete && !a.weak && !a.conditional);
  const timers=meta.native.resources.filter(r=>r.kind==='interval');
  assert.equal(timers.length,2);
  const [active,cancelled]=timers;
  assert.equal(active.state,'active');
  assert.equal(cancelled.state,'released');
  const ids=a.path.map(p=>p.id);
  assert.equal(nodes[a.id].name,'Witness');
  assert.ok(ids.includes(meta.nativeIds[active.callbackId]));
  assert.ok(ids.includes(meta.nativeIds[active.wrapperId]));
  assert.equal(a.path.at(-2).to.name,'bound_this');
  assert.ok(Object.values(nodes).some(n=>n.name==='tick' && n.definition));
  console.log('Verified active native registration, wrapper, callback, receiver, location and cancelled peer');
} finally {
  dispose(dir);
  assert.ok(!existsSync(join(dir,'scratch')));
}
