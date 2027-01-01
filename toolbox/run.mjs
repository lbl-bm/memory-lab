import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { findBrowser, hash } from '../src/config.mjs';
import { collectSample, assertSameState } from '../src/runner.mjs';
import { withDeadline, withBrowserStage } from '../src/deadline.mjs';
import { assessOwnership, projection } from '../src/ownership-report.mjs';
import { verifyWrites } from '../src/write-sites.mjs';
import { dispose } from '../experiments/memlab-route/offline.mjs';
import { analyze, bridge, take } from './heap.mjs';
import { bootstrap, compileApp, serve } from './app.mjs';
import { installExitObserver } from './exit-observer.mjs';
import { discoverExits } from './discovery.mjs';
import { buildInfo, directory, modes, read, save, digest, inside, ms, artifactHashes } from './lib.mjs';

export const policy={mode:'Standard',warmup:1,cycles:3,settleMs:250,gcPasses:2,followupMs:1000,
  actionMs:10000,sessionMs:120000,resources:512,events:2048,identities:4096,heapMiB:256,memsafe:false};
const phase=(page,name)=>page.evaluate(value=>globalThis.__mlSession.phase(value),name);
const flags=['--enable-automation','--disable-background-networking','--disable-extensions',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'];

export function project(file) {
  const cfg=read(file),dir=dirname(resolve(file));
  assert.equal(cfg.format,'memory-lab-project/1');
  assert.match(cfg.id,/^[a-zA-Z0-9_-]{1,64}$/);
  assert.ok(!!cfg.url!==!!cfg.entry,'Set either a loopback URL or a local entry');
  const p={id:cfg.id,scenario:resolve(dir,cfg.scenario),revision:cfg.revision??null};
  if(cfg.role==='after')p.role='after';
  if (cfg.url) {
    const u=new URL(cfg.url);
    assert(['http:','https:'].includes(u.protocol) && ['localhost','127.0.0.1','[::1]'].includes(u.hostname)
      && !u.username && !u.password,'Expected credential-free loopback URL');
    p.url=u.href;
  } else {
    p.app={root:resolve(dir,cfg.root??'.'),entry:resolve(dir,cfg.entry)};
    for (const name of ['html','style']) if (cfg[name]) p.app[name]=resolve(dir,cfg[name]);
  }
  return p;
}

export async function prepare(p,probe) {
  const start=performance.now();
  const scenario=await import(pathToFileURL(p.scenario).href);
  for (const hook of ['setup','action','back','assertBaseline']) {
    assert.equal(typeof scenario[hook],'function','Scenario must implement '+hook);
  }
  const runtime=await bootstrap(probe);
  const app=p.app?await compileApp(p.app,probe):null;
  const scenarioHash=digest(p.scenario);
  const details={id:p.id,revision:p.revision??app?.sourceDigest??null,scenarioHash,
    inputHash:app?.sourceDigest??null,scriptHash:app?.hash??null,bootstrapHash:hash(runtime),
    warnings:app?.warnings??0,sourceTagging:!!(app&&probe),preparationMs:ms(start)};
  return {scenario,scenarioFile:p.scenario,runtime,app,details,url:p.url,probe};
}

async function observe(page,scenario,role) {
  if (!scenario.subject) return;
  if (scenario.joint) return page.evaluate(scenario.subject,role);
  const handle=await page.evaluateHandle(scenario.subject,role==='retired'||role==='warmup'?'opened':'peer');
  try {
    await page.evaluate(({value,role})=>{
      const lab=globalThis.__mlSession;
      if (role==='check') lab.confirm(value);
      else lab.watch(value,role);
    },{value:handle,role});
  } finally { await handle.dispose(); }
}

async function exercise(browser,url,prepared,report,meta,heapDir) {
  const {scenario,runtime,app}=prepared;
  const heap=!!heapDir,origin=new URL(url).origin;
  const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',locale:'en-US',timezoneId:'UTC'});
  try {
    await context.route('**/*',route=>{
      const target=new URL(route.request().url());
      if (target.origin===origin && !target.username && !target.password) return route.continue();
      report.blocked++;
      return route.abort();
    });
    await context.routeWebSocket('**/*',ws=>{report.blocked++;ws.close();});
    await context.addInitScript({content:runtime});
    const page=await context.newPage();
    page.setDefaultTimeout(policy.actionMs);
    page.on('pageerror',()=>report.pageErrors++);
    page.on('console',msg=>{if(msg.type()==='error') report.consoleErrors++;});
    const cdp=await context.newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    const isolate=async()=>(await cdp.send('Runtime.getIsolateId')).id;
    const {arguments:args}=await cdp.send('Browser.getBrowserCommandLine');
    const user=args.find(x=>x.startsWith('--user-data-dir='));
    assert(user && !args.includes('--no-sandbox'),'Expected a sandboxed, isolated browser');
    meta.profile=hash(user); meta.isolate=await isolate();
    report.profile=meta.profile; report.isolate=meta.isolate;
    report.sandbox=true;
    const hooks=async(name,...args)=>{
      report.stage=name;
      const result=await withBrowserStage(browser,()=>scenario[name](page,...args),policy.actionMs,name);
      assert.notEqual(result,false,'Behavior assertion failed: '+name);
      report.behavior.push(name);
      return result;
    };
    const sample=async(name,cycle)=>{
      report.stage=name;
      const s=await collectSample(cdp,name,cycle,policy.settleMs);
      report.samples.push({phase:name,cycle,forcedGC:s.forcedGC,heapBytes:s.heap.usedSize});
    };
    const shot=async name=>{
      if (!heap) return;
      report.stage='heap-'+name;
      assert.equal(await isolate(),meta.isolate);
      meta.shots.push(await take(cdp,heapDir,name));
    };
    report.stage='navigate';
    await page.goto(url,{waitUntil:'load'});
    if (app) {
      const actual=await page.evaluate(async()=>{
        const bytes=await (await fetch('/app.js')).arrayBuffer();
        return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
      });
      assert.equal(actual,app.hash,'Application digest mismatch');
    }
    await hooks('setup');
    if(heap&&!scenario.subject&&!scenario.joint&&await page.evaluate(installExitObserver))meta.exitFrames=[];
    const checkpoint=async(stage,cycle)=>{
      if(meta.exitFrames)meta.exitFrames.push(await page.evaluate(
        ([s,n])=>globalThis.__mlExitSample(s,n),[stage,cycle]));
    };
    const baseline=await hooks('assertBaseline');
    assert.ok(baseline && typeof baseline==='object','assertBaseline must return a comparable state');
    report.baselineHash=hash(JSON.stringify(baseline));
    if (scenario.subject && scenario.peer) await observe(page,scenario,'companion');
    const check=async()=>{
      assertSameState(baseline,await hooks('assertBaseline'));
      if (scenario.peer) {
        await hooks('peer');
        await observe(page,scenario,'check');
        assertSameState(baseline,await hooks('assertBaseline'));
      }
    };
    for (let n=0;n<=policy.cycles;n++) {
      const current=n?'return-'+n:'warmup';
      await phase(page,current);
      await page.evaluate(()=>globalThis.__mlSession.before());
      await checkpoint('before',n);
      await hooks('action',n);
      await checkpoint('open',n);
      await observe(page,scenario,n?'retired':'warmup');
      await page.evaluate(()=>globalThis.__mlSession.mounted());
      if (n===policy.cycles) await shot('B');
      await hooks('back',n);
      await checkpoint('returned',n);
      await page.evaluate(()=>globalThis.__mlSession.closed());
      await check();
      await sample(current,n);
      if (!n) await shot('A');
    }
    await phase(page,'followup');
    if (scenario.followup) await hooks('followup');
    await delay(policy.followupMs);
    await check();
    await checkpoint('followup',policy.cycles);
    await sample('followup',policy.cycles);
    await shot('F');
    assert.equal(meta.isolate,await isolate());
    const end=await page.evaluate(()=>globalThis.__mlSession.finish());
    if (end.probe) meta.native=end.probe.native;
    if (heap) await bridge(cdp,meta,url,app);
    await phase(page,'reopen');
    await hooks('action',policy.cycles+1);
    await hooks('back',policy.cycles+1);
    await check();
    assert.equal(meta.isolate,await isolate());
    assert.equal(context.pages().length,1,'Unexpected extra page');
    assert.equal(report.blocked+report.pageErrors+report.consoleErrors,0,'Blocked requests or browser errors');
    report.peer=scenario.peer?'checked':'not-run';
    report.reopen='checked';
    return end;
  } finally { await context.close(); }
}

// The frozen projection expects each exported identity to have been first
// allocated as "declared-target". For multi-role objects reconcile the export
// category in a copy of the ledger, never the raw meter or budget.
export function budgetFor(probe,facts) {
  const {journal,counts,report,objects,declarations,allocations}=probe;
  assert.equal(objects.length,allocations.length);
  assert.equal(objects.length,report.objects);
  assert.equal(new Set(objects.map(x=>x.id)).size,objects.length);
  assert.equal(facts.length,declarations.length);
  assert.equal(facts.length,journal.rows.length);
  const credited=new Set(),shared=[],ledger=structuredClone(counts);
  for (const [i,obj] of objects.entries()) {
    const {phase,op}=allocations[i];
    assert.equal(obj.roles[0],op);
    if (!obj.roles.includes('declared-target')) continue;
    const fact=facts.find(f=>f.objectId===obj.id);
    assert(fact && !credited.has(fact.label));
    assert(declarations.some(d=>d.objectId===obj.id && d.label===fact.label && d.role==='target'));
    assert(journal.rows.some(r=>r.objectId===obj.id && r.label===fact.label && r.alive===fact.alive));
    credited.add(fact.label);
    if (op==='declared-target') continue;
    const layer=ledger[phase].objects;
    const first=layer[op],declared=layer['declared-target']??={received:0,kept:0,dropped:0};
    assert(first.kept>0 && first.received>0);
    first.received--; first.kept--; declared.received++; declared.kept++;
    shared.push({objectId:obj.id,label:fact.label,phase,op});
  }
  assert.equal(credited.size,facts.length);
  // There may be no objects at all in an unlabelled, static page.
  if (!objects.length && !Object.values(ledger).some(row=>row.objects)) {
    (ledger.setup??={}).objects={'declared-target':{received:0,kept:0,dropped:0}};
  }
  return {...projection(ledger,report,journal),shared};
}

export function siteList(rank,sites) {
  const site=id=>sites[id] && (({file,line,column,sourceHash})=>({file,line,column,sourceHash}))(sites[id]);
  return JSON.parse(JSON.stringify(rank.top.map(g=>({write:site(g.site),holder:site(g.holdingSite),
    ownerEnd:site(g.ownerEnd),instances:g.instances.map(p=>p.label)}))));
}

function review(end,app) {
  if (!end.probe) return null;
  const {journal,counts,native}=end.probe;
  const budget=budgetFor(end.probe,end.facts);
  const sites=app?verifyWrites(journal,app.sites,app.code,f=>readFileSync(inside(app.base,f),'utf8')):{};
  const rank=assessOwnership(journal,sites,end.facts);
  return {used:budget.used,shared:budget.shared,coverage:native.coverage,errors:journal.errors,
    declarations:end.probe.declarations,allocations:end.probe.allocations,objects:end.probe.objects,report:end.probe.report,
    sites,counts,journal,rank,top:siteList(rank,sites)};
}

export async function runSession(prepared,mode,parent,expectedChrome) {
  assert(modes.includes(mode));
  const heap=['heap','combined'].includes(mode);
  assert.equal(prepared.probe,['probe','combined'].includes(mode));
  const start=performance.now(), dir=directory(parent,'session-'),key='capture';
  const report={format:'memory-lab-session/1',tool:buildInfo(),started:new Date().toISOString(),mode,policy,
    project:prepared.details,status:'failed',stage:'start',behavior:[],samples:[],pageErrors:0,consoleErrors:0,blocked:0};
  const meta={shots:[]};
  let server,browser,profile,end;
  try {
    assert.equal(digest(prepared.scenarioFile),prepared.details.scenarioHash);
    let heapDir;
    if (heap) {
      heapDir=join(dir,'scratch',key);
      mkdirSync(heapDir,{recursive:true});
      mkdirSync(join(dir,'sidecars',key),{recursive:true});
    }
    if (prepared.app) server=await serve(prepared.app);
    const chrome=await findBrowser();
    const t=performance.now();
    try {
      browser=await chromium.launch({headless:true,executablePath:chrome,chromiumSandbox:true,args:flags,timeout:policy.actionMs});
      report.chrome=browser.version();
      if (expectedChrome) assert.equal(report.chrome,expectedChrome,'Chrome version mismatch');
      const session=await browser.newBrowserCDPSession();
      const args=(await session.send('Browser.getBrowserCommandLine')).arguments;
      profile=args.find(a=>a.startsWith('--user-data-dir='))?.slice(16);
      await session.detach();
      end=await withDeadline(exercise(browser,server?.url??prepared.url,prepared,report,meta,heapDir),
        Math.max(1,policy.sessionMs-ms(t)),'Browser session');
    } finally {
      try { await browser?.close(); } finally { await server?.close(); }
      report.browserMs=ms(t);
      report.temporaryProfileRemoved=!!profile && !existsSync(profile);
    }
    assert(report.temporaryProfileRemoved && report.browserMs<=policy.sessionMs,'Browser cleanup or deadline failed');
    report.stage='audit';
    report.facts=end.facts;
    if (prepared.scenario.joint) report.related=end.related;
    // Only the scenario declares intentional retention. Draft confidence
    // cannot change what the application promises to release.
    if(prepared.scenario.lifetime){
      const lifetime=prepared.scenario.lifetime;
      for(const [role,expectation] of Object.entries(lifetime)){
        assert(['target','related','dom'].includes(role)&&['release','retain','candidate'].includes(expectation));
      }
      end.lifetime=report.lifetime=lifetime;
    }
    report.dom=end.dom;
    report.shots=meta.shots;
    report.probe=review(end,prepared.app);
    report.heap=heap?analyze(dir,key,meta,end,prepared.app):null;
    if(meta.exitFrames)report.discovery=discoverExits(meta.exitFrames,report.heap.paths);
    report.evidenceMs=report.browserMs+(report.heap?.defaultMs??0)+(report.heap?.queryMs??0);
    report.stage='complete';report.status='completed';
  } catch(err) {
    report.error=String(err.message).slice(0,450);
  } finally {
    if (existsSync(join(dir,'scratch'))) {
      try { dispose(dir); }
      catch {report.status='failed';report.error='scratch-cleanup-failed';}
    }
    report.elapsedMs=ms(start);
    report.finished=new Date().toISOString();
    save(join(dir,'session.json'),report);
    if (report.status==='completed') save(join(dir,'checksums.json'),artifactHashes(dir));
  }
  return {dir,report};
}
