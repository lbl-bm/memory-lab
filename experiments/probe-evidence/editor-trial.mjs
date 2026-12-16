// Run from this directory: node editor-trial.mjs --debug | --score NEW_DIRECTORY
// APP_ROOT defaults to ./app. Each scored batch is independent and immutable.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { join, resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { esbuild } from './src/build-dependencies.mjs';
import { writePlugin, verifyWrites } from './src/write-sites.mjs';
import { assessOwnership, projection } from './src/ownership-report.mjs';
import { withDeadline } from './src/deadline.mjs';
import { findBrowser } from './src/config.mjs';

const script = fileURLToPath(import.meta.url);
const home = dirname(script);
const debug = process.argv[2] === '--debug';
const out = process.argv[3];
assert(debug || (process.argv[2] === '--score' && /^[\w-]+$/.test(out ?? '')),
  'Use --debug or --score NEW_DIRECTORY');
const root = resolve(home, process.env.APP_ROOT ?? './app', 'handsontable');
const src = join(root, 'src');
const version = JSON.parse(readFileSync(join(root, 'package.json'))).version;
const sha = data => createHash('sha256').update(data).digest('hex');
const scriptSha = sha(readFileSync(script));
const uiTimeout = 10_000, sessionTimeout = 120_000;
const viewport = { width: 1280, height: 900 };
const phases = ['warmup', 'return-1', 'return-2', 'return-3'];
const order = ['off-1', 'off-2', 'off-3', 'on-1', 'on-2', 'on-3'];
const artefacts = {};
function save(file, data) {
  const bytes = JSON.stringify(data, null, 2) + '\n';
  writeFileSync(join(home, out, file), bytes, { flag: 'wx' });
  artefacts[file] = sha(bytes);
}
if (!debug) {
  mkdirSync(join(home, out));
  const files = ['runner','build-dependencies','resource-observer','ownership-observer',
    'observation-meter','write-sites','ownership-report','config','deadline','capture-evidence']
    .map(name => 'src/' + name + '.mjs').concat('package.json','pnpm-lock.yaml');
  save('frozen.json', { at: new Date().toISOString(), script: 'editor-trial.mjs', scriptSha,
    version, node: process.version, appRoot: relative(home, dirname(root)).replaceAll('\\','/'),
    order, phases, viewport, uiTimeout, sessionTimeout, settleMs: 250, followupDelayMs: 1000,
    roles: { setup: 'companion', warmup: 'warmup', scored: 'retired' },
    reopen: 'after the single final read, UI only',
    tools: Object.fromEntries(files.map(file => [file, sha(readFileSync(join(home, file)))])) });
  console.log('Frozen SHA256', scriptSha);
}
const tmp = join(home, 'editor-browser-tmp');
mkdirSync(tmp, { recursive: true });
process.env.TMP = process.env.TEMP = process.env.TMPDIR = tmp;
const { chromium } = await import('playwright-core');
const { collectSample } = await import('./src/runner.mjs');
const executablePath = await findBrowser('C:/Program Files/Google/Chrome/Application/chrome.exe');

const html = '<!doctype html><meta charset="utf-8"><title>Two local grids</title>' +
  '<style>body{padding:24px}main{display:flex;gap:36px;margin-top:28px}main>div{width:420px}</style>' +
  '<button id="open">Open</button> <button id="close" disabled>Close</button>' +
  '<main id="host"><div id="peer"></div></main>' +
  '<script src="/observe.js"></script><script src="/grid.js"></script><script src="/host.js"></script>';

const probeEntry = [
  "import { observationMeter } from './src/observation-meter.mjs';",
  "import { ownershipObserver, nativeBudget } from './src/ownership-observer.mjs';",
  "import { installResourceObserver } from './src/resource-observer.mjs';",
  "const meter = observationMeter();",
  "const writes = globalThis.__mlWrites = ownershipObserver(meter);",
  "const observer = installResourceObserver({registry:{sites:[]},epochId:crypto.randomUUID(),meter,...nativeBudget});",
  "globalThis.probe = {meter,writes,observer};",
].join('\n');

async function build(on) {
  const sites = [];
  const define = { 'process.env.HOT_VERSION': JSON.stringify(version),
    'process.env.HOT_BUILD_DATE': '"2026-05-13"', 'process.env.HOT_RELEASE_DATE': '"2026-05-13"' };
  const options = { absWorkingDir: home, platform: 'browser', target: 'esnext', format: 'iife',
    bundle: true, write: false, minify: false };
  const grid = (await esbuild.build({ ...options, entryPoints: [join(src, 'index.js')],
    globalName: 'LocalGrid', define, plugins: on ? [writePlugin(src, sites)] : [] })).outputFiles[0].text;
  const observe = on ? (await esbuild.build({ ...options,
    stdin: { contents: probeEntry, resolveDir: home } })).outputFiles[0].text : '';
  const host = '(' + fixture.toString() + ')(LocalGrid.default, globalThis.probe, ' + debug + ');';
  const assets = new Map([['/',html],['/observe.js',observe],['/grid.js',grid],['/host.js',host]]);
  return { assets, grid, sites, hashes: Object.fromEntries([...assets].map(([k,v]) => [k, sha(v)])) };
}

// This function lives on the page. The host holds the live grids only.
// Object identity is checked independently with WeakRef in both scored conditions.
function fixture(Grid, probe, debug) {
  let phase = 'setup', temporary = null, lastClose = null, sampled = false;
  const records = [], finished = new Set(), labels = new Set(), seen = new WeakSet();
  const byId = id => document.getElementById(id);
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const gridFor = id => id === 'peer' ? peer : temporary;
  const cell = id => byId(id).querySelector('.ht_master tbody tr:first-child td:first-child');
  function declare(object, id, component) {
    if (debug || sampled) return;
    const role = id === 'peer' ? 'companion' : phase === 'warmup' ? 'warmup' : 'retired';
    const label = (id === 'peer' ? 'companion' : phase) + '.' + component;
    if (labels.has(label)) {
      check(records.find(r => r.label === label).ref.deref() === object, 'unexpected identity change');
      return;
    }
    check(!seen.has(object), 'ambiguous object identity');
    seen.add(object);
    labels.add(label);
    let objectId = null;
    if (probe) {
      objectId = probe.observer.trackObject(object, String(label));
      check(objectId && probe.writes.watch(object, objectId, label), 'watch rejected');
    }
    records.push({ label, phase, role, objectId, ref: new WeakRef(object) });
  }
  function create(id) {
    const grid = new Grid(byId(id), { data: [['red', 'east'], ['blue', 'west'], ['gold', 'north']],
      licenseKey: 'non-commercial-and-evaluation' });
    check(!grid.isDestroyed && grid.getDataAtCell(0,0) === 'red', 'fresh grid');
    declare(grid, id, 'grid');
    // Only direct components with their own destroy lifecycle, no recursive graph search.
    for (const [name, {value}] of Object.entries(Object.getOwnPropertyDescriptors(grid))) {
      if (value && typeof value === 'object' && !(value instanceof Node) &&
          value !== window && typeof value.destroy === 'function') declare(value, id, name);
    }
    return grid;
  }
  const peer = create('peer');
  byId('open').onclick = () => {
    check(!temporary && !byId('temp'), 'already open');
    const node = document.createElement('div');
    node.id = 'temp';
    byId('host').append(node);
    temporary = create('temp');
    byId('open').disabled = true;
    byId('close').disabled = false;
  };
  byId('close').onclick = () => {
    check(temporary && !temporary.isDestroyed && temporary !== peer, 'not open');
    const node = byId('temp');
    const wrapper = temporary.rootWrapperElement, portal = temporary.rootPortalElement;
    temporary.destroy();
    const destroyed = temporary.isDestroyed === true;
    temporary = null;
    node.remove();
    lastClose = { phase, destroyed, detached: !node.isConnected && !wrapper.isConnected && !portal.isConnected };
    check(destroyed && lastClose.detached && !peer.isDestroyed, 'incomplete teardown');
    finished.add(phase);
    byId('open').disabled = false;
    byId('close').disabled = true;
  };
  globalThis.testUI = {
    phase(next) {
      phase = next;
      probe?.meter.phase(next);
    },
    state() {
      const ids = Array.from(byId('host').children, node => node.id);
      return { ids, wrappers: document.querySelectorAll('.ht-root-wrapper').length,
        portals: document.querySelectorAll('.ht-portal').length, peerLive: !peer.isDestroyed,
        hasTemporary: !!temporary, lastClose, peerValue: peer.getDataAtCell(0,0) };
    },
    opened(id) {
      const editor = gridFor(id).getActiveEditor();
      check(editor?.isOpened() && editor.hot === gridFor(id), 'active editor');
      check(document.activeElement === byId(id).querySelector('textarea.handsontableInput'), 'focus');
      declare(editor, id, 'activeEditor');
      return true;
    },
    committed(id, text) {
      const grid = gridFor(id);
      return grid.getDataAtCell(0,0) === text && cell(id).textContent === text &&
        !grid.getActiveEditor()?.isOpened();
    },
    read() {
      check(!sampled && phase === 'followup', 'invalid final read');
      sampled = true;
      const facts = records.map(({ref, ...r}) => {
        const obj = ref.deref();
        if (probe) check(probe.observer.resolve(r.objectId) === obj, 'mismatched weak identity');
        return { ...r, alive: !!obj, ended: r.role !== 'companion' && finished.has(r.phase) };
      });
      if (!probe) return { facts };
      const journal = probe.writes.snapshot();
      const native = probe.observer.report();
      const report = { resources: native.resources.length, events: native.events.length,
        objects: native.objects.length, epochId: native.epochId, coverage: native.coverage,
        declarations: native.declarations };
      return { facts, journal, report, counts: probe.meter.report() };
    },
  };
}

async function edit(page, id, before, after) {
  const cell = page.locator('#' + id + ' .ht_master tbody tr:first-child td:first-child');
  await cell.waitFor({ state: 'visible' });
  assert.equal(await cell.textContent(), before);
  await cell.dblclick();
  await page.locator('#' + id + ' textarea.handsontableInput:focus').waitFor({ state:'visible' });
  assert.equal(await page.evaluate(key => testUI.opened(key), id), true);
  await page.keyboard.press('Control+a');
  await page.keyboard.type(after);
  await page.keyboard.press('Enter');
  await page.waitForFunction(([key, value]) => testUI.committed(key, value), [id, after]);
  return { id, before, after, editorFocused: true, modelAndCellMatched: true };
}
async function round(page, phase) {
  await page.evaluate(name => testUI.phase(name), phase);
  await page.locator('#open').click();
  await page.locator('#peer .ht_master td').first().waitFor({ state: 'visible' });
  await page.locator('#temp .ht_master td').first().waitFor({ state: 'visible' });
  const open = await page.evaluate(() => testUI.state());
  assert.deepEqual(open.ids, ['peer', 'temp']);
  assert(open.peerLive && open.hasTemporary && open.wrappers === 2 && open.portals === 2);
  assert.equal(open.peerValue, 'red');
  const tempEdit = await edit(page, 'temp', 'red', 'lime');
  await page.locator('#close').click();
  await page.locator('#temp').waitFor({ state: 'detached' });
  const peerEdit = await edit(page, 'peer', 'red', 'cyan');
  const restored = await edit(page, 'peer', 'cyan', 'red');
  const returned = await page.evaluate(() => testUI.state());
  assert.deepEqual(returned, { ids: ['peer'], wrappers: 1, portals: 1,
    peerLive: true, hasTemporary: false, lastClose: { phase, destroyed: true, detached: true },
    peerValue: 'red' });
  return { phase, open: open.ids, tempEdit, peerEdit, restored, returned };
}

async function runSession(name, build) {
  const started = Date.now();
  const report = { name, startedAt: new Date(started).toISOString(), version, scriptSha,
    bundles: build.hashes, probe: name.startsWith('on-'), rounds: [], samples: [],
    blocked: [], pageErrors: [], consoleErrors: [] };
  const server = createServer((req, res) => {
    const bytes = build.assets.get(req.url);
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'none'");
    res.setHeader('Cache-Control', 'no-store');
    if (bytes === undefined) { res.writeHead(req.url === '/favicon.ico' ? 204 : 404); res.end(); return; }
    res.setHeader('Content-Type', req.url === '/' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8');
    res.end(bytes);
  });
  let browser;
  try {
    await withDeadline((async () => {
      await new Promise((done, fail) => server.once('error', fail).listen(0,'127.0.0.1', done));
      const origin = 'http://127.0.0.1:' + server.address().port;
      browser = await chromium.launch({ headless: true, executablePath, chromiumSandbox: true,
        timeout: 30_000, args: ['--disable-background-networking','--disable-component-update',
          '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
      report.browser = { version: browser.version(), fresh: true, chromiumSandbox: true, viewport };
      const context = await browser.newContext({ viewport, locale:'en-US', timezoneId:'UTC', serviceWorkers:'block' });
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === origin) return route.continue();
        report.blocked.push(url.origin);
        return route.abort('blockedbyclient');
      });
      const page = await context.newPage();
      page.setDefaultNavigationTimeout(uiTimeout);
      page.setDefaultTimeout(uiTimeout);
      page.on('pageerror', err => { report.pageErrors.push(err.message); if (debug) console.error(err.message); });
      page.on('console', msg => { if (msg.type() === 'error') report.consoleErrors.push(msg.text()); });
      const cdp = !debug && await context.newCDPSession(page);
      if (!debug) await cdp.send('HeapProfiler.enable');
      await page.goto(origin, { waitUntil: 'load' });
      assert.equal(await page.evaluate(() => !!globalThis.testUI), true);
      assert.equal(await page.evaluate(() => !!globalThis.probe), report.probe);
      for (const [i, phase] of phases.entries()) {
        report.rounds.push(await withDeadline(round(page, phase), uiTimeout, phase));
        if (!debug) report.samples.push(await collectSample(cdp, phase, i, 250));
      }
      await page.evaluate(() => testUI.phase('followup'));
      if (!debug) {
        await delay(1000);
        report.samples.push(await collectSample(cdp, 'followup', 3, 250));
        report.measurement = await withDeadline(page.evaluate(() => testUI.read()), uiTimeout, 'final read');
      }
      report.reopen = await withDeadline(round(page, 'reopen'), uiTimeout, 'reopen');
      assert.deepEqual(report.pageErrors, []);
      assert.deepEqual(report.consoleErrors, []);
      assert.deepEqual(report.blocked, []);
      await context.close();
    })(), sessionTimeout, name);
    report.status = 'completed';
  } catch (err) {
    report.status = 'failed';
    report.error = err.stack;
    throw err;
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
    report.elapsedMs = Date.now() - started;
    if (!debug) save(name + '.json', report);
    else console.log(JSON.stringify({ phases: report.rounds.map(r => r.phase), reopen: report.reopen,
      errors: report.pageErrors, consoleErrors: report.consoleErrors, blocked: report.blocked }));
  }
  return report;
}

const plain = await build(false);
if (debug) {
  await runSession('debug', plain);
} else {
  const enabled = await build(true);
  assert.equal(enabled.hashes['/host.js'], plain.hashes['/host.js']);
  const observed = [];
  for (const name of order) {
    assert.equal(sha(readFileSync(script)), scriptSha);
    const on = name.startsWith('on-');
    const report = await runSession(name, on ? enabled : plain);
    if (on) observed.push(report);
    console.log(name, report.status, report.elapsedMs, 'ms');
  }
  const verified = observed.map(({ name, measurement }) => {
    const { journal, report, counts, facts } = measurement;
    const sources = verifyWrites(journal, enabled.sites, enabled.grid, file => readFileSync(join(src, file), 'utf8'));
    assert(facts.every(f => journal.rows.some(r => r.label === f.label && r.objectId === f.objectId)));
    const budget = projection(counts, report, journal);
    save(name + '-verification.json', { sources, budget, registrySize: enabled.sites.length });
    return { name, journal, sources, facts };
  });
  for (const { name, journal, sources, facts } of verified) {
    save(name + '-prediction.json', assessOwnership(journal, sources, facts));
  }
  const hashes = [scriptSha + '  ../editor-trial.mjs',
    ...Object.entries(artefacts).map(([file, digest]) => digest + '  ' + file)];
  writeFileSync(join(home, out, 'SHA256SUMS'), hashes.join('\n') + '\n', { flag: 'wx' });
  console.log('Reports:', out);
}
