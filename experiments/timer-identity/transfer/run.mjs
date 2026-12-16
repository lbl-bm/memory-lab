import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, writeFileSync, appendFileSync, mkdirSync, readdirSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { esbuild } from './src/build-dependencies.mjs';
import { collectSample } from './src/runner.mjs';
import { withDeadline } from './src/deadline.mjs';
import { writePlugin, verifyWrites } from './src/write-sites.mjs';
import { projection, assessOwnership } from './src/ownership-report.mjs';

const root = dirname(fileURLToPath(import.meta.url));
assert.equal(process.cwd(), root);
assert.equal(process.version, 'v24.13.0');
const command = process.argv[2];
assert(['ui','freeze','measure','verify'].includes(command));
const app = resolve(process.env.APP_ROOT ?? 'app');
const slash = s => s.split(sep).join('/');
const rel = p => slash(relative(root, p));
const sha = data => createHash('sha256').update(data).digest('hex');
const json = v => JSON.stringify(v, null, 2) + '\n';
const now = () => new Date().toISOString();
const read = p => readFileSync(p);
const parse = p => JSON.parse(read(p).toString());
const save = (p, data) => writeFileSync(p, data, {flag:'wx'});
const saveJson = (p, data) => save(p, json(data));
function fresh(p) { mkdirSync(p); return p; }
function files(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(e => {
    const path = join(dir,e.name);
    if (e.isDirectory()) return files(path);
    assert(e.isFile(), 'Input must be a plain file');
    return [path];
  }).sort();
}
const script = join(root,'run.mjs');
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const expectedChrome = '159.0.8154.59';
function hashes(list, base) {
  return Object.fromEntries(list.map(path => [slash(relative(base,path)),sha(read(path))]));
}
function input() {
  const source = [...files(join(app,'src')),join(app,'dist','tagify.css')];
  return {
    scriptSha256:sha(read(script)), node:process.version, browser:expectedChrome,
    documentation:hashes(['PROCEDURE.md','reproduce.md','pnpm-lock.yaml'],root),
    tools:hashes(files(join(root,'src')),root),
    packages:hashes(['esbuild','typescript','playwright-core'].map(pkg=>join(root,'node_modules',pkg,'package.json')),root),
    source:hashes(source,app)
  };
}
const inputs = input();
const inputId = sha(json(inputs.source));
const experiment = join(root,'run-'+inputId.slice(0,16));
const freezeDir = join(experiment,'frozen');
const results = join(experiment,'record');
const planPath = join(freezeDir,'plan.json');
const sealPath = join(freezeDir,'seal.json');
const phases = ['warmup','return-1','return-2','return-3'];
const order = ['off-1','off-2','off-3','on-1','on-2','on-3'];
const limits = { actionMs:10000, sessionMs:120000, settleMs:250, followupDelayMs:1000 };
function plan() {
  return {
    inputs,
    subjects:['The editor returned by new Tagify(input), one per document. Default options.',
      'The same project note stays open, while each draft gets a distinct input, editor and generation.'],
    generations:['setup',...phases].map((phase,generation)=>({generation,phase,
      label:generation===0?'note-0':'draft-'+generation,
      role:generation===0?'companion':generation===1?'warmup':'retired'})),
    enrollment:'At construction, one independent WeakRef and WeakMap identity per editor in both arms. In on only, trackObject and watch once. No post-hoc subject selection.',
    end:'Before destruction, match editor and original input to their generation and confirm its mounted editor and two visible tags. Invoke destroy exactly once. Check detached editor, section and input, cleared host slot, and interactive note.',
    actions:'Check project. Click new. Require a fresh empty draft. Type review Enter, draft Enter, confirm both. Click discard. Check project. Type check Enter on note and click its remove button. Check project only. Repeat for warmup and three returns.',
    sampling:'After each complete return including warmup, collectSample(cdp,phase,index,250), index 0..3. Then followup after 1000 ms with the same helper and cycle 3. One terminal read in the same page before the separate business-only reopen.',
    terminal:'Deref each independent subject just once. Snapshot journal, observer report (lengths, coverage), and meter once in on. No additional weak reads in business checks.',
    reopen:'After terminal evidence only, re-open and check a fresh empty draft, discard once and verify interactive note. Excluded from measurement.',
    scoring:'Use verifyWrites, projection, assessOwnership unchanged. Report only top as returned. Exclude warmup and companion. No static fallback or filtering.',
    isolation:'One fresh sandboxed headless Chrome launch, temporary profile, blocked service workers, only exact loopback origin allowed. Per-launch OS-assigned port. No snapshots.',
    limits,order, failure:'Save incomplete evidence and any errors. No retries. Independent launches keep their fixed order.'
  };
}

const observerEntry = `
import { observationMeter } from './src/observation-meter.mjs';
import { ownershipObserver, nativeBudget } from './src/ownership-observer.mjs';
import { installResourceObserver } from './src/resource-observer.mjs';
const meter = observationMeter();
const writes = globalThis.__mlWrites = ownershipObserver(meter);
const observer = installResourceObserver({ registry: { sites: [] }, epochId: crypto.randomUUID(), meter, ...nativeBudget });
globalThis.probe = { meter, writes, observer };
meter.phase('setup');
`;

const host = `
import Tagify from './app.js';
const ui = document.body.dataset.ui === 'true';
const probe = globalThis.probe;
const byId = id => document.getElementById(id);
let phase = 'setup', generation = 0, draft = null, terminalRead = false;
const refs = [], editorIds = new WeakMap(), inputIds = new WeakMap(), history = [];
function need(ok,reason) { if (!ok) throw Error(reason); }
function mounted(slot) {
  const {input, editor, section, entry} = slot;
  return editorIds.get(editor) === entry && inputIds.get(input) === entry &&
    input.isConnected && section.isConnected && editor.DOM.originalInput === input &&
    section.contains(input) && section.contains(editor.DOM.scope) &&
    section.contains(editor.DOM.input) && editor.DOM.input.isContentEditable;
}
function create(section, input, n) {
  const label = n ? 'draft-'+n : 'note-0';
  const entry = { label, generation:n, phase, initial:input.value, destroyCalls:0,
    freshInput:!inputIds.has(input), freshEditor:false, ended:false };
  const editor = new Tagify(input);
  entry.freshEditor = !editorIds.has(editor);
  need(entry.freshInput && entry.freshEditor,'reused document');
  inputIds.set(input,entry);
  editorIds.set(editor,entry);
  const slot = {input,editor,section,entry};
  entry.mounted = mounted(slot);
  need(entry.mounted,'document mount');
  if (!ui && phase!=='reopen') {
    const objectId = probe ? probe.observer.trackObject(editor,String(label)) : 'independent-'+n;
    need(objectId && (!probe || probe.writes.watch(editor,objectId,label)),'identity declaration');
    entry.objectId = objectId;
    entry.role = !n ? 'companion' : phase==='warmup' ? 'warmup' : 'retired';
    refs.push({entry,ref:new WeakRef(editor)});
  }
  history.push(entry);
  return slot;
}
const note = create(byId('note'),byId('project'),0);
byId('new').onclick = () => {
  need(!draft && !byId('draft'),'duplicate draft');
  const section = document.createElement('section');
  section.id = 'draft';
  const title = document.createElement('h2');
  title.textContent = '临时草稿';
  const input = document.createElement('input');
  section.append(title,input);
  byId('workspace').append(section);
  draft = create(section,input,++generation);
  byId('new').disabled = true;
  byId('discard').hidden = false;
};
byId('discard').onclick = () => {
  need(draft && mounted(draft),'draft replaced before close');
  const {input,editor,section,entry} = draft;
  const scope = editor.DOM.scope;
  entry.sameEditorAtClose = editorIds.get(editor) === entry && editorIds.get(editor).generation === generation;
  entry.sameInputAtClose = inputIds.get(input) === entry && editor.DOM.originalInput === input;
  entry.tagsAtClose = Array.from(scope.querySelectorAll('.tagify__tag-text'),x=>x.textContent.trim());
  need(entry.phase===phase && entry.sameEditorAtClose && entry.sameInputAtClose && !entry.destroyCalls,'identity at close');
  entry.destroyCalls++;
  editor.destroy();
  entry.destroyReturned = true;
  entry.wrapperDetached = !scope.isConnected;
  section.remove();
  draft = null;
  entry.inputDetached = !input.isConnected;
  entry.sectionDetached = !section.isConnected && !byId('draft');
  entry.hostReleased = draft===null;
  entry.ended = entry.destroyCalls===1 && entry.destroyReturned && entry.wrapperDetached &&
    entry.inputDetached && entry.sectionDetached && entry.hostReleased;
  need(entry.ended && mounted(note),'close did not restore note');
  byId('new').disabled = false;
  byId('discard').hidden = true;
};
globalThis.documentsRun = {
  setPhase(name) { phase=name; probe?.meter.phase(name); },
  state() {
    return {phase,generation,noteMounted:mounted(note),noteLabel:note.entry.label,
      draftMounted:draft ? mounted(draft) : false, current:draft?.entry.label ?? null,
      history:structuredClone(history)};
  },
  finish() {
    need(!ui && !terminalRead && phase==='followup' && !draft && mounted(note),'terminal read');
    terminalRead = true;
    const facts = refs.map(({entry,ref})=>{
      const {label,generation,phase,objectId,role,ended} = entry;
      const object = ref.deref();
      const alive = object !== undefined;
      const identity = alive ? editorIds.get(object)===entry : null;
      const sameCompanion = role==='companion' ? object===note.editor : null;
      return {label,generation,phase,objectId,role,ended,alive,identity,sameCompanion};
    });
    const value = {facts,history:structuredClone(history),pageEpoch:globalThis.pageEpoch};
    if (probe) {
      value.journal = probe.writes.snapshot();
      const r = probe.observer.report();
      value.report = {resources:r.resources.length,events:r.events.length,objects:r.objects.length,
        coverage:r.coverage,epochId:r.epochId,declarations:r.declarations};
      value.counts = probe.meter.report();
    }
    return value;
  }
};
globalThis.pageEpoch = crypto.randomUUID();
document.body.dataset.ready='true';
`;

function html(arm) {
  return `<!doctype html><html lang="zh"><head><meta charset="utf-8">
  <title>项目笔记</title><link rel="stylesheet" href="/tagify.css"><link rel="icon" href="data:,">
  </head><body data-ui="${arm==='ui'}"><main id="workspace"><section id="note">
  <h2>项目笔记</h2><input id="project" value="project"></section>
  <p><button id="new">新建草稿</button><button id="discard" hidden>放弃草稿</button></p>
  </main>${arm==='on'?'<script src="/observer.js"></script>':''}
  <script type="module" src="/host.js"></script></body></html>`;
}
async function bundle(arm,dir) {
  const on = arm==='on', sites = [];
  const build = {write:false, bundle:true, platform:'browser', target:'es2022', metafile:true, logLevel:'silent'};
  const product = await esbuild.build({...build,absWorkingDir:app,entryPoints:['src/tagify.js'],format:'esm',
    plugins:on?[writePlugin(app,sites)]:[]});
  const body = {'index.html':Buffer.from(html(arm)),'host.js':Buffer.from(host),
    'app.js':Buffer.from(product.outputFiles[0].contents),'tagify.css':read(join(app,'dist','tagify.css'))};
  if (on) {
    const observer = await esbuild.build({...build,format:'iife',
      stdin:{contents:observerEntry,sourcefile:'observer-entry.js',resolveDir:root}});
    body['observer.js'] = Buffer.from(observer.outputFiles[0].contents);
    save(join(dir,'observer-entry.js'),observerEntry);
    saveJson(join(dir,'observer-build.json'),observer.metafile);
  }
  const digests = {};
  for (const [name,data] of Object.entries(body)) {
    save(join(dir,name),data);
    digests[name] = sha(data);
  }
  saveJson(join(dir,'sites.json'),sites);
  saveJson(join(dir,'build.json'),product.metafile);
  saveJson(join(dir,'served.json'),digests);
  return {sites,body,digests,dir};
}
function errorInfo(error,stage) {
  return {stage,name:error.name,message:error.message,stack:error.stack,time:now()};
}
async function session(name,arm,dir,build,freeze) {
  const ui = arm==='ui';
  const startClock = performance.now();
  const receipt = {name,arm,startedAt:now(),node:process.version,inputs,freeze,
    scriptSha256:inputs.scriptSha256,artifacts:rel(build.dir),digests:build.digests,
    limits,business:[],samples:[],errors:[],pageErrors:[],consoleErrors:[],navigations:[],
    isolation:{headless:true,chromiumSandbox:true,temporaryProfile:true,serviceWorkers:'block',
      blocked:[],served:[]},status:'pending'};
  let browser, context, page, cdp, stage='server', expired=false;
  const trace = (step,value) => {
    stage=step;
    appendFileSync(join(dir,'actions.ndjson'),JSON.stringify({step,time:now(),value})+'\n');
  };
  const phaseTrace = (step,value) => {
    trace(step,value);
    receipt.business.push({step,time:now(),...value});
  };
  const server = createServer((req,res)=>{
    const file = req.url==='/'?'index.html':req.url.slice(1);
    if (!Object.hasOwn(build.body,file) || req.method!=='GET' || req.headers.host!==new URL(receipt.isolation.origin).host) {
      res.writeHead(403); res.end(); return;
    }
    const bytes = build.body[file];
    const type = file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html';
    receipt.isolation.served.push({file,sha256:sha(bytes),length:bytes.length});
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"});
    res.end(bytes);
  });
  async function steps() {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const origin = receipt.isolation.origin = 'http://127.0.0.1:'+server.address().port;
    const temp = fresh(join(dir,'temporary'));
    process.env.TMP = process.env.TEMP = process.env.TMPDIR = temp;
    const flags = ['--enable-automation','--disable-background-networking','--disable-extensions','--disable-component-update',
      '--disable-sync','--disable-domain-reliability','--disable-default-apps','--disable-client-side-phishing-detection',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--proxy-server=http://127.0.0.1:0',
      '--proxy-bypass-list=127.0.0.1'];
    trace('launch',{origin,flags});
    browser = await chromium.launch({headless:true,executablePath:chrome,chromiumSandbox:true,timeout:10000,args:flags});
    if (expired) return browser.close();
    const version = browser.version();
    receipt.browser={executable:chrome,version};
    assert.equal(version,expectedChrome);
    const protocol = await browser.newBrowserCDPSession();
    const {arguments:args} = await protocol.send('Browser.getBrowserCommandLine');
    const profile = args.find(arg=>arg.startsWith('--user-data-dir=')).slice('--user-data-dir='.length);
    receipt.isolation.profile = profile;
    receipt.isolation.noSandboxFlag = args.includes('--no-sandbox');
    receipt.isolation.extensionsDisabled = args.includes('--disable-extensions');
    receipt.isolation.flags = flags;
    assert(!receipt.isolation.noSandboxFlag && receipt.isolation.extensionsDisabled);
    assert(resolve(profile).startsWith(temp+sep),'Expected unique local temporary profile');
    await protocol.detach();
    trace('context',receipt.browser);
    context = await browser.newContext({viewport:{width:1120,height:780},locale:'zh-CN',timezoneId:'UTC',serviceWorkers:'block'});
    await context.route('**/*', route=>{
      const url = new URL(route.request().url());
      if (url.origin===origin && Object.hasOwn(build.body,url.pathname==='/'?'index.html':url.pathname.slice(1))) return route.continue();
      receipt.isolation.blocked.push(url.origin);
      return route.abort('blockedbyclient');
    });
    page = await context.newPage();
    page.setDefaultTimeout(limits.actionMs);
    page.setDefaultNavigationTimeout(limits.actionMs);
    page.on('pageerror',error=>receipt.pageErrors.push(errorInfo(error,stage)));
    page.on('console',msg=>{if(msg.type()==='error') receipt.consoleErrors.push(msg.text());});
    page.on('framenavigated',frame=>{if(frame===page.mainFrame()) receipt.navigations.push(frame.url());});
    if (!ui) {
      cdp=await context.newCDPSession(page);
      await cdp.send('HeapProfiler.enable');
      await cdp.send('Runtime.enable');
      cdp.on('Runtime.executionContextCreated',({context})=>{
        if (context.auxData?.isDefault && context.origin===origin) {
          (receipt.mainWorlds??=[]).push(context.uniqueId);
        }
      });
    }
    trace('setup');
    await page.goto(origin+'/',{waitUntil:'load'});
    await page.locator('body[data-ready=true]').waitFor({state:'attached'});
    receipt.pageEpoch = await page.evaluate(()=>globalThis.pageEpoch);
    assert.deepEqual([...new Set(receipt.isolation.served.map(s=>s.file))].sort(),Object.keys(build.body).sort());
    const check = async (label,note,draft,action) => {
      const state = await page.evaluate(()=>{
        function visible(el) {
          return !!el && el.getClientRects().length>0 && getComputedStyle(el).visibility==='visible';
        }
        function documentView(id) {
          const section = document.getElementById(id);
          if(!section) return null;
          const span = section.querySelector('.tagify__input');
          const tags = [...section.querySelectorAll('.tagify__tag-text')];
          return {tags:tags.map(el=>el.innerText.trim()), tagsVisible:tags.every(visible),
            title:section.querySelector('h2').innerText,editable:visible(span)&&span.isContentEditable,
            pending:span.innerText.replaceAll('\u200b','').trim()};
        }
        return {epoch:globalThis.pageEpoch, note:documentView('note'),draft:documentView('draft'),
          newEnabled:!document.getElementById('new').disabled,discardVisible:visible(document.getElementById('discard')),
          ...globalThis.documentsRun.state()};
      });
      phaseTrace(label,{action,state});
      assert.equal(state.epoch,receipt.pageEpoch);
      assert(state.noteMounted && state.note.editable && state.note.tagsVisible);
      assert.equal(state.noteLabel,'note-0');
      assert.equal(state.note.title,'项目笔记');
      assert.deepEqual(state.note.tags,note);
      assert.equal(state.note.pending,'');
      assert.equal(state.draftMounted,!!draft);
      assert.equal(state.newEnabled,!draft);
      assert.equal(state.discardVisible,!!draft);
      if(draft) {
        assert.equal(state.current,'draft-'+state.generation);
        assert.equal(state.draft.title,'临时草稿');
        assert(state.draft.tagsVisible && state.draft.editable);
        assert.deepEqual(state.draft.tags,draft);
        assert.equal(state.draft.pending,'');
        assert.equal(state.history.at(-1).initial,'');
        assert(state.history.at(-1).freshInput && state.history.at(-1).freshEditor);
      } else {
        assert.equal(state.draft,null);
        assert.equal(state.current,null);
      }
      return state;
    };
    async function enter(id,value) {
      const slot = page.locator('#'+id+' .tagify__input');
      trace('keyboard-'+value);
      await slot.click();
      await page.keyboard.type(value);
      await page.keyboard.press('Enter');
      await page.locator('#'+id+' .tagify__tag-text').filter({hasText:new RegExp('^'+value+'$')}).waitFor({state:'visible'});
    }
    const setPhase = async phase=>{
      trace('phase-'+phase);
      await page.evaluate(phase=>globalThis.documentsRun.setPhase(phase),phase);
    };
    async function cycle(phase,index,reopen=false) {
      await setPhase(phase);
      await page.getByRole('button',{name:'新建草稿',exact:true}).click();
      const open = await check(phase+'-empty',['project'],[],'click new draft');
      assert.equal(open.generation,index+1);
      assert.equal(open.phase,phase);
      if(!reopen) {
        await enter('draft','review');
        await check(phase+'-review',['project'],['review'],'click draft input, review, Enter');
        await enter('draft','draft');
        await check(phase+'-draft',['project'],['review','draft'],'click draft input, draft, Enter');
      }
      await page.getByRole('button',{name:'放弃草稿',exact:true}).click();
      await page.locator('#draft').waitFor({state:'detached'});
      const closed = await check(phase+'-closed',['project'],null,'click discard');
      const entry = closed.history.at(-1);
      assert(entry.ended && entry.hostReleased && entry.sameInputAtClose && entry.sameEditorAtClose);
      assert.equal(entry.destroyCalls,1);
      assert.deepEqual(entry.tagsAtClose,reopen?[]:['review','draft']);
      await enter('note','check');
      await check(phase+'-check',['project','check'],null,'click note input, check, Enter');
      const checkTag = page.locator('#note .tagify__tag').filter({hasText:'check'});
      await checkTag.getByRole('button',{name:'remove tag'}).click();
      await checkTag.waitFor({state:'detached'});
      const back = await check(phase+'-back',['project'],null,'click remove check');
      if(ui) await page.screenshot({path:join(dir,phase+'-back.png'),timeout:10000});
      return back;
    }
    const start = await check('project',['project'],null,'initial project note');
    assert.equal(start.history[0].initial,'project');
    for (const [index,phase] of phases.entries()) {
      const end = await cycle(phase,index);
      if(!ui) {
        trace('sample-'+phase);
        const sample = await collectSample(cdp,phase,index,250);
        receipt.samples.push(sample);
        trace('sampled-'+phase,sample);
      } else assert(end.noteMounted);
    }
    if (!ui) {
      await setPhase('followup');
      await delay(1000);
      const sample = await collectSample(cdp,'followup',3,250);
      receipt.samples.push(sample);
      trace('sampled-followup',sample);
      const terminal = await page.evaluate(()=>globalThis.documentsRun.finish());
      receipt.terminalTime = now();
      receipt.facts = terminal.facts;
      receipt.closure = terminal.history;
      saveJson(join(dir,'terminal.json'),terminal);
      trace('terminal-saved');
      if(arm==='on') {
        for (const key of ['journal','report','counts']) saveJson(join(dir,key+'.json'),terminal[key]);
        const {journal,counts,report,facts} = terminal;
        try {
          const sources = verifyWrites(journal,build.sites,build.body['app.js'].toString(),
            file=>read(join(app,file)).toString('utf8'));
          saveJson(join(dir,'sources.json'),sources);
          const ranking = assessOwnership(journal,sources,facts);
          saveJson(join(dir,'ranking.json'),ranking);
          saveJson(join(dir,'top.json'),ranking.top);
        } catch(error) { receipt.errors.push(errorInfo(error,'source-or-ranking')); }
        try {
          const budget = projection(counts,report,journal);
          saveJson(join(dir,'projection.json'),budget);
        } catch(error) { receipt.errors.push(errorInfo(error,'projection')); }
      }
      assert.equal(terminal.pageEpoch,receipt.pageEpoch);
      assert.equal(terminal.facts.length,5);
      for (const fact of terminal.facts) {
        const expected = plan().generations[fact.generation];
        for (const key of Object.keys(expected)) assert.equal(fact[key],expected[key]);
        assert.equal(fact.ended,fact.generation!==0);
        if (fact.alive) assert(fact.identity);
        if (fact.role==='companion') assert(fact.sameCompanion);
      }
      assert.equal(receipt.mainWorlds?.length,1);
    }
    const reopenIndex = receipt.business.length;
    const restored = await cycle('reopen',4,true);
    receipt.reopen = {steps:receipt.business.splice(reopenIndex),excluded:true,restored:restored.noteMounted};
    assert.equal(receipt.navigations.length,1);
    assert.equal(receipt.isolation.blocked.length,0);
    assert.equal(receipt.pageErrors.length,0);
    assert.equal(receipt.consoleErrors.length,0);
    trace('finished');
  }
  try {
    await withDeadline(steps(),limits.sessionMs,'session');
  } catch(error) {
    expired=true;
    receipt.errors.push(errorInfo(error,stage));
    if(ui && page && !page.isClosed()) {
      try {await page.screenshot({path:join(dir,'ui-error.png'),timeout:10000});} catch {}
    }
  } finally {
    try {await context?.close();} catch(error) { receipt.errors.push(errorInfo(error,'context-close')); }
    try {await browser?.close();} catch(error) { receipt.errors.push(errorInfo(error,'browser-close')); }
    if(server.listening) {server.closeAllConnections(); server.close();}
    receipt.isolation.temporaryProfileRemoved = !existsSync(receipt.isolation.profile ?? join(dir,'unavailable'));
    receipt.elapsedMs = Math.round(performance.now()-startClock);
    receipt.finishedAt = now();
    receipt.status = receipt.errors.length || receipt.elapsedMs>limits.sessionMs?'failed':'completed';
    saveJson(join(dir,'receipt.json'),receipt);
  }
  return receipt;
}
function manifest(paths) {
  return paths.sort().map(p=>sha(read(p))+'  '+rel(p)).join('\n')+'\n';
}
function evidence() {
  const uiRuns = readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory() && e.name.startsWith('ui-'));
  const paths = [script,...files(experiment),...uiRuns.flatMap(d=>files(join(root,d.name)))];
  return paths.filter(p=>!p.includes(sep+'temporary'+sep) && p!==join(experiment,'SHA256SUMS'));
}
function checkFreeze() {
  const seal = parse(sealPath);
  assert.equal(seal.planSha256,sha(read(planPath)));
  assert.equal(seal.scriptSha256,sha(read(script)));
  assert.deepEqual(parse(planPath),plan());
  assert.deepEqual(input(),inputs);
  assert.equal(read(join(freezeDir,'SHA256SUMS')).toString(),manifest([script,planPath,sealPath]));
  return seal;
}
if(command==='ui') {
  assert(!existsSync(experiment));
  const dir = fresh(join(root,'ui-'+randomUUID()));
  save(join(dir,'ui-script.mjs'),read(script));
  const built = await bundle('ui',fresh(join(dir,'bundle')));
  const run = await session('visible-ui','ui',dir,built,null);
  console.log(rel(dir),run.status,run.elapsedMs,run.browser,run.isolation,run.errors,run.pageErrors,run.consoleErrors,run.business.length,run.reopen?.restored);
  if(run.status!=='completed') process.exitCode = 1;
}
if(command==='freeze') {
  fresh(experiment);
  fresh(freezeDir);
  saveJson(planPath,plan());
  const seal = {frozenAt:now(),scriptSha256:inputs.scriptSha256,planSha256:sha(read(planPath)),
    inputsSha256:sha(json(inputs)),inputId,toolsSha256:sha(json(inputs.tools)),experiment:rel(experiment)};
  saveJson(sealPath,seal);
  save(join(freezeDir,'SHA256SUMS'),manifest([script,sealPath,planPath]));
  console.log(checkFreeze());
}
if(command==='measure') {
  const freeze = checkFreeze();
  fresh(results);
  const log = {start:now(),freeze,order,runs:[],errors:[]};
  try {
    const bundles = {};
    for(const name of order) {
      const arm = name.split('-')[0];
      const dir = fresh(join(results,name));
      if(!bundles[arm]) bundles[arm] = await bundle(arm,fresh(join(results,'bundle-'+arm)));
      const receipt = await session(name,arm,dir,bundles[arm],freeze);
      log.runs.push({name,status:receipt.status,elapsedMs:receipt.elapsedMs,receiptSha256:sha(read(join(dir,'receipt.json')))});
      console.log(name,receipt.status,receipt.elapsedMs);
    }
    assert.deepEqual(input(),inputs);
  } catch(error) { log.errors.push(errorInfo(error,'experiment')); }
  finally {
    log.end=now();
    saveJson(join(results,'experiment.json'),log);
    save(join(experiment,'SHA256SUMS'),manifest(evidence()));
  }
  if(log.errors.length || log.runs.some(r=>r.status!=='completed')) process.exitCode=1;
}
if(command==='verify') {
  const freeze = checkFreeze();
  const sums = join(experiment,'SHA256SUMS');
  assert.equal(read(sums).toString(),manifest(evidence()));
  console.log('integrity',rel(sums),sha(read(sums)),evidence().length);
  const log = parse(join(results,'experiment.json'));
  assert.equal(log.errors.length,0);
  assert.deepEqual(log.runs.map(r=>r.name),order);
  const profiles = new Set(), origins = new Set();
  for(const row of log.runs) {
    const dir = join(results,row.name);
    const receiptPath = join(dir,'receipt.json');
    const r = parse(receiptPath);
    assert.equal(sha(read(receiptPath)),row.receiptSha256);
    assert.equal(r.scriptSha256,freeze.scriptSha256);
    console.log(row.name,r.status,r.errors,r.pageErrors,r.consoleErrors);
    if(r.status!=='completed') {process.exitCode=1; continue;}
    assert.equal(r.samples.length,5);
    assert.deepEqual(r.samples.map(s=>s.phase),[...phases,'followup']);
    assert(r.samples.every(s=>s.forcedGC));
    assert.equal(r.business.length,25);
    assert(r.reopen.excluded && r.reopen.restored && r.reopen.steps.length===4);
    assert(r.closure.every((e,i)=>e.mounted && e.generation===i && e.ended===!!i && e.destroyCalls===Number(!!i)));
    assert.equal(r.mainWorlds.length,1);
    assert.equal(r.navigations.length,1);
    assert(r.isolation.temporaryProfileRemoved && !r.isolation.noSandboxFlag);
    profiles.add(r.isolation.profile);
    origins.add(r.isolation.origin);
    for (const served of r.isolation.served) {
      assert.equal(sha(read(join(root,r.artifacts,served.file))),served.sha256);
    }
    console.log('heapBytes',r.samples.map(s=>s.heap.usedSize),'domNodes',r.samples.map(s=>s.dom.nodes),
      'alive',r.facts.map(f=>[f.label,f.alive]),'reopened',r.reopen.restored);
    if(r.arm==='on') {
      const load = stem=>parse(join(dir,stem+'.json'));
      const terminal = load('terminal');
      for (const key of ['journal','counts','report']) assert.deepEqual(load(key),terminal[key]);
      assert.deepEqual(r.facts,terminal.facts);
      assert.equal(terminal.journal.rows.length,r.facts.length);
      for (const fact of r.facts) {
        const actual=terminal.journal.rows.find(item=>item.label===fact.label);
        assert(actual && actual.phase===fact.phase && actual.objectId===fact.objectId && actual.alive===fact.alive);
      }
      assert.deepEqual(load('top'),load('ranking').top);
      console.log('projection',load('projection').used,'coverage',load('report').coverage,'top',JSON.stringify(load('top')));
    }
  }
  assert.equal(profiles.size,order.length);
  console.log('distinctOrigins',origins.size,'distinctProfiles',profiles.size);
}
