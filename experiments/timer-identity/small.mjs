// Real browser timers and independent WeakRefs. No upstream input or ranking key.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { esbuild } from '../../src/build-dependencies.mjs';
import { markWrites, writePlugin, verifyWrites } from '../../src/write-sites.mjs';
import { assessOwnership,projection } from '../../src/ownership-report.mjs';
import { collectSample } from '../../src/runner.mjs';
import { findBrowser } from '../../src/config.mjs';

const runtime = JSON.parse(readFileSync(new URL('../callback-identity/runtime.json',import.meta.url)));
const output = mkdtempSync(resolve('runs/timer-small-'));
console.log(output);
const probe = (await esbuild.build({stdin:{contents:`
  import {observationMeter} from './src/observation-meter.mjs';
  import {ownershipObserver,nativeBudget} from './src/ownership-observer.mjs';
  import {installResourceObserver} from './src/resource-observer.mjs';
  const meter = observationMeter();
  const writes = globalThis.__mlWrites = ownershipObserver(meter);
  const observer = installResourceObserver({meter,...nativeBudget,registry:{sites:[]},epochId:crypto.randomUUID()});
  globalThis.probe = {meter,writes,observer};
`, resolveDir:process.cwd()},bundle:true,write:false,platform:'browser'})).outputFiles[0].text;

const input = `function bindJob(run, owner) {
  const values = [owner];
  return function() { return run.apply(null, values); };
}
class Queue {
  constructor() { this.work = bindJob(this.deliver, this); }
  deliver(self) { self.job(); }
  set(delay, callback) {
    this.job = callback;
    this.handle = globalThis.setTimeout(this.work, delay);
  }
}
class Task {
  hits = 0;
  queue = new Queue();
  interval() {
    const view = { channel: { subject: this } };
    this.handle = globalThis.setInterval(() => {
      view.channel.subject.hits++;
      globalThis.counts[view.channel.subject.label]++;
    }, 10);
  }
  schedule() {
    this.handle = globalThis.setTimeout(() => {
      this.hits++; globalThis.counts[this.label]++;
      const next = this.successor || this;
      next.schedule();
    }, 10);
  }
  poll() {
    this.queue.set(10, () => {
      this.hits++; globalThis.counts[this.label]++;
      this.poll();
    });
  }
  close() {}
}`;
const source = input + '\nglobalThis.Task = Task;';
const build = { initialOptions:{}, onLoad(){} };
writePlugin('.',[]).setup(build);
const marked = markWrites(source,'tasks.js');
const bundle = build.initialOptions.banner.js + '\n' + marked.code;
function start() {
  const p=globalThis.probe;
  p?.meter.phase('warmup');
  for (let i=0;i<200;i++) new EventTarget().addEventListener('event',()=>{});
  p?.meter.phase('return-1');
  globalThis.refs=[];
  globalThis.counts={};
  function create(label, role='retired') {
    const obj=new Task();
    obj.label=label;
    counts[label]=0;
    const objectId=p?.observer.trackObject(obj,label);
    if (p && !p.writes.watch(obj,objectId,label)) throw Error('missing enrollment');
    refs.push({label,role,objectId,ref:new WeakRef(obj)});
    return obj;
  }
  const interval=create('interval'), loop=create('loop'), queue=create('queue');
  const cancelled=create('cancelled'), previous=create('handoff'), peer=create('peer','companion');
  interval.interval();
  loop.schedule();
  queue.poll();
  cancelled.poll();
  clearTimeout(cancelled.queue.handle);
  previous.successor=peer;
  previous.schedule();
  for (const obj of [interval,loop,queue,cancelled,previous]) obj.close();
  globalThis.resident=peer;
}
function finish() {
  const p=globalThis.probe;
  const facts=refs.map(({ref, ...fact})=>({...fact,phase:'return-1',ended:fact.role==='retired',alive:!!ref.deref()}));
  if(!p) return {facts,countsByTask:counts};
  const journal=p.writes.snapshot(), r=p.observer.report();
  return {facts,countsByTask:counts,journal,counts:p.meter.report(),
    report:{resources:r.resources.length,events:r.events.length,objects:r.objects.length}};
}
async function session(on) {
  const server=createServer((req,res)=>{
    const files={'/':'<!doctype html><link rel="icon" href="data:,"><script src="/probe"></script><script src="/sample"></script>',
      '/probe':on?probe:'','/sample':on?bundle:source};
    res.writeHead(200,{'Content-Type':req.url==='/'?'text/html':'text/javascript'});
    res.end(files[req.url]);
  }).listen(0,'127.0.0.1');
  await once(server,'listening');
  let browser;
  try {
    browser=await chromium.launch({executablePath:await findBrowser(),chromiumSandbox:true,headless:true});
    assert.equal(browser.version(),runtime.chrome);
    const page=await browser.newPage(), errors=[];
    const origin='http://127.0.0.1:'+server.address().port;
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
    page.on('pageerror',e=>errors.push(e.message));
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    await page.goto(origin);
    await page.evaluate(start);
    const sample=await collectSample(cdp,'return-1',1,250);
    await page.evaluate(()=>globalThis.probe?.meter.phase('followup'));
    await delay(1000);
    const followup=await collectSample(cdp,'followup',1,250);
    const data=await page.evaluate(finish);
    const result={on,chrome:browser.version(),sample,followup,errors,...data};
    if(on) {
      result.sources=verifyWrites(data.journal,marked.sites,bundle,()=>source);
      result.budget=projection(data.counts,data.report,data.journal);
      result.prediction=assessOwnership(data.journal,result.sources,data.facts);
    }
    writeFileSync(join(output,on?'on.json':'off.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
    assert.deepEqual(errors,[]);
    assert.deepEqual(data.facts.filter(f=>f.alive).map(f=>f.label),['interval','loop','queue','peer']);
    const c=data.countsByTask;
    assert.ok(c.interval>1 && c.loop>1 && c.queue>1 && c.peer>1 && c.handoff===1 && c.cancelled===0);
    return result;
  } finally {
    try { await browser?.close(); } finally {server.closeAllConnections();server.close();}
  }
}
const off=await session(false), on=await session(true);
assert.deepEqual(off.facts.map(f=>f.alive),on.facts.map(f=>f.alive));
const predicted=on.prediction.top.flatMap(g=>g.instances);
assert.deepEqual(predicted.map(t=>t.label).sort(),['interval','loop','queue']);
for(const instance of predicted) assert.equal(!!instance.previous,instance.label!=='interval');
assert.ok(on.counts.warmup.resources.addEventListener.dropped>0);
console.log('Verified real timers, cancellation, handoff, weak parity, and 3 source paths',on.budget.used);
