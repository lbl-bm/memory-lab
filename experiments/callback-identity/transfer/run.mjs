import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { esbuild } from './src/build-dependencies.mjs';
import { writePlugin, verifyWrites } from './src/write-sites.mjs';
import { projection, assessOwnership } from './src/ownership-report.mjs';
import { collectSample } from './src/runner.mjs';
import { withDeadline } from './src/deadline.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
assert.equal(resolve(root), process.cwd(), 'Run at the packet root');
const app = resolve(process.env.APP_ROOT || './app');
const command = process.argv[2];
const scriptName = 'run.mjs', evidence = 'evidence', planFile = 'evidence/plan.json';
const sha = data => createHash('sha256').update(data).digest('hex');
const digest = file => sha(readFileSync(file));
const scriptDigest = digest(scriptName);
const utc = () => new Date().toISOString();
const save = (file, data) => writeFileSync(file, data, { flag: 'wx' });
const json = (file, value) => save(file, JSON.stringify(value, null, 2) + '\n');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const order = ['off-1','off-2','off-3','on-1','on-2','on-3'];
const phases = ['setup','warmup','return-1','return-2','return-3','followup'];
const settings = {
  node: 'v24.13.0', browser: '159.0.8154.59',
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  viewport: { width: 1280, height: 900 }, locale: 'en-US', timezoneId: 'UTC',
  headless: true, chromiumSandbox: true, serviceWorkers: 'block', temporaryProfile: true,
  server: '127.0.0.1', order, phases, previewsPerReturn: 1,
  settleMs: 250, forcedCollectionsPerSample: 2, extraFollowupMs: 1000,
  maxUIWaitMs: 10000, maxSessionMs: 120000,
  limits: { declarations: 64, resources: 512, events: 2048, identitiesUpperBound: 4096 },
  values: { resident: 'Page 42', append: ' edited', initialDraft: 'Temporary draft', line: 'Revision one', suffix: ' saved' },
  actions: [
    'Click the resident editor, type the marker and check its independent document.',
    'Warmup and each measured return use one trusted Preview click. In the handler synchronously open the attached temporary textarea with autofocus, declare both objects, read its value, restore the textarea and hide the panel. Check each return by UI and business state.',
    'After each return including warmup use collectSample once. In followup wait another 1000 ms and use the same helper once. Read all weak identities exactly once at the end, before subsequent input and reopening.',
    'After scoring append to the resident document, open the draft normally, type a new line, save/close, reopen and verify, continue input and save/close. Check both documents throughout.'
  ],
  observations: [
    'Declare getDoc() and the editor returned by fromTextArea once per generation. Use distinct labels, a WeakSet for uniqueness and independent WeakRefs in both arms. Keep the resident pair as companion. Exclude the warmup pair. Only the three retired preview pairs can be scored.',
    'Record the original textarea identity, editor/document relationship, wrapper attachment, removal, saved content, visibility, displayed character count and unique generation separately from liveness. No DOM elements are watched.',
    'Use only writePlugin on the app in the on arm and the supplied generic native observer bundle. Export only the frozen snapshot, meter report, native lengths and coverage. Use exact source verification, projection and assessOwnership without changes. No manual ranking, extra write logs, heap dumps, selection or retries.'
  ],
  commands: ['node --check run.mjs','node run.mjs ui','node run.mjs freeze','node run.mjs measure','node run.mjs verify']
};
const walk = path => readdirSync(path, { withFileTypes: true }).flatMap(entry => {
  const name = join(path, entry.name);
  return entry.isDirectory() ? walk(name) : [name];
}).sort();
const slash = file => file.replaceAll('\\', '/');
function inputs() {
  const tools = read('tools.json');
  for (const [file, expected] of Object.entries(tools)) assert.equal(digest(file), expected, file);
  assert.equal(process.version, settings.node);
  assert.equal(read('node_modules/playwright-core/package.json').version, '1.62.1');
  const source = Object.fromEntries(walk(app).map(file => [slash(relative(app,file)), digest(file)]));
  return { scriptDigest, tools, toolsManifest: digest('tools.json'), procedure: digest('PROCEDURE.md'),
    reproduction: digest('reproduce.md'), source, sourceDigest: sha(JSON.stringify(source)), settings };
}

// This function is served separately from the app and never transformed by the write plugin.
function host(scored, initialDraft) {
  const CM = globalThis.EditorModule.default;
  const probe = globalThis.probe;
  const get = id => document.getElementById(id);
  const residentField = get('residentField'), draftField = get('draftField'), panel = get('panel');
  const records = [], seen = new WeakSet();
  const pageId = crypto.randomUUID();
  let phase = 'setup', clicks = 0, normalEditor = null, terminalRead = false;
  function declare(editor, generation, field) {
    const doc = editor.getDoc();
    const valid = editor.getTextArea() === field && doc.getEditor() === editor &&
      editor.getWrapperElement().isConnected && field.isConnected && field.style.display === 'none';
    if (!valid) throw Error('Unconfirmed editor/document association');
    if (!scored) return;
    const role = generation === 0 ? 'companion' : generation === 1 ? 'warmup' : 'retired';
    for (const [subject, object] of [['document', doc], ['editor', editor]]) {
      if (seen.has(object)) throw Error('Reused observed identity');
      seen.add(object);
      const label = (generation ? 'preview-' + generation : 'resident-0') + '-' + subject;
      const objectId = probe ? probe.observer.trackObject(object, String(label)) : 'weak-' + (records.length + 1);
      if (!objectId || (probe && !probe.writes.watch(object, objectId, label))) throw Error('Declaration failed');
      records.push({ label, phase, generation, objectId, role, subject, ended: false, ref: new WeakRef(object),
        opening: { textArea: field.id, attached: valid, editorDocumentPair: true, unique: true } });
    }
  }

  draftField.value = initialDraft;
  const resident = CM.fromTextArea(residentField);
  declare(resident, 0, residentField);
  get('preview').onclick = event => {
    if (!event.isTrusted || !panel.hidden || normalEditor) throw Error('Unexpected preview entry');
    const generation = ++clicks;
    panel.hidden = false;
    const editor = CM.fromTextArea(draftField, { autofocus: true });
    declare(editor, generation, draftField);
    const value = editor.getValue();
    editor.toTextArea();
    panel.hidden = true;
    get('length').textContent = String(value.length);
    const closed = {
      generation, trusted: event.isTrusted, detached: !editor.getWrapperElement().isConnected,
      restored: draftField.isConnected && draftField.style.display === '',
      saved: draftField.value === value, noEditor: !panel.querySelector('.CodeMirror'),
      panelHidden: panel.hidden, characters: value.length
    };
    if (!closed.detached || !closed.restored || !closed.saved || !closed.noEditor || !closed.panelHidden)
      throw Error('Draft did not close');
    for (const record of records) if (record.generation === generation) {
      record.ended = true;
      record.closure = { ...closed };
    }
  };
  get('open').onclick = () => {
    if (!panel.hidden || normalEditor) throw Error('Already editing');
    panel.hidden = false;
    normalEditor = CM.fromTextArea(draftField);
  };
  get('save').onclick = () => {
    normalEditor.toTextArea();
    normalEditor = null;
    panel.hidden = true;
  };
  globalThis.ui = {
    phase(name) { phase = name; probe?.meter.phase(name); },
    state() {
      return { pageId, phase, clicks, foreground: document.visibilityState === 'visible' && document.hasFocus(),
        resident: resident.getValue(), residentAttached: resident.getWrapperElement().isConnected &&
          resident.getDoc().getEditor() === resident && resident.getTextArea() === residentField,
        twoSources: residentField !== draftField && residentField.isConnected && draftField.isConnected,
        draft: normalEditor ? normalEditor.getValue() : draftField.value,
        normal: !!normalEditor, collapsed: panel.hidden, draftRestored: draftField.style.display === '',
        editors: document.querySelectorAll('.CodeMirror').length, characters: get('length').textContent,
        probe: !!probe, version: CM.version };
    },
    end() {
      if (!scored || terminalRead || phase !== 'followup') throw Error('Out-of-order terminal read');
      terminalRead = true;
      const facts = records.map(({ ref, ...row }) => ({ ...row, alive: ref.deref() !== undefined }));
      if (!probe) return { facts };
      const journal = probe.writes.snapshot();
      const native = probe.observer.report();
      const report = { resources: native.resources.length, events: native.events.length,
        objects: native.objects.length, coverage: native.coverage };
      return { facts, journal, report, counts: probe.meter.report() };
    }
  };
}

async function build(on, scored) {
  const sites = [];
  const opts = { bundle: true, write: false, format: 'iife', platform: 'browser', target: 'es2022' };
  const bundled = await esbuild.build({ ...opts, entryPoints: [join(app, 'src/codemirror.js')],
    globalName: 'EditorModule', plugins: on ? [writePlugin(app, sites)] : [] });
  const bundle = bundled.outputFiles[0].text;
  const routes = new Map();
  routes.set('/app.js', bundle);
  routes.set('/host.js', '(' + host.toString() + ')(' + scored + ',' + JSON.stringify(settings.values.initialDraft) + ');');
  routes.set('/codemirror.css', readFileSync(join(app, 'lib/codemirror.css'), 'utf8'));
  if (on) {
    const contents = [
      "import { observationMeter } from './src/observation-meter.mjs';",
      "import { ownershipObserver, nativeBudget } from './src/ownership-observer.mjs';",
      "import { installResourceObserver } from './src/resource-observer.mjs';",
      "const meter = observationMeter();",
      "const writes = globalThis.__mlWrites = ownershipObserver(meter);",
      "const observer = installResourceObserver({ registry: { sites: [] }, epochId: crypto.randomUUID(), meter, ...nativeBudget });",
      "globalThis.probe = { meter, writes, observer };",
      "meter.phase('setup');"
    ].join('\n');
    const observer = await esbuild.build({ ...opts, stdin: { contents, resolveDir: root, loader: 'js' } });
    routes.set('/probe.js', observer.outputFiles[0].text);
  }
  routes.set('/', [
    '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><title>编辑页</title>',
    '<link rel="stylesheet" href="/codemirror.css"><link rel="icon" href="data:,">',
    '<body><section id="resident"><textarea id="residentField"></textarea></section>',
    '<button id="preview">快速预览</button><output id="length"></output>',
    '<button id="open">打开草稿</button>',
    '<section hidden id="panel"><textarea id="draftField"></textarea><button id="save">保存并关闭</button></section>',
    on ? '<script src="/probe.js"></script>' : '',
    '<script src="/app.js"></script><script src="/host.js"></script></body></html>'
  ].join(''));
  return { routes, bundle, sites, hashes: Object.fromEntries([...routes].map(([key, text]) => [key,sha(text)])) };
}

async function exercise(page, cdp, report, scored) {
  const value = settings.values;
  let token;
  const check = async (name, resident, draft, normal, clicks) => {
    const state = await page.evaluate(() => globalThis.ui.state());
    const expected = {
      pageId: token ??= state.pageId, clicks, foreground: true, resident,
      residentAttached: true, twoSources: true, draft, normal, collapsed: !normal,
      draftRestored: !normal, editors: normal ? 2 : 1, characters: clicks ? String(value.initialDraft.length) : '',
      probe: report.on
    };
    const pass = Object.entries(expected).every(([key, v]) => v === state[key]);
    report.business.push({ name, state, expected, pass });
    assert.ok(pass, 'Business check failed: ' + name);
  };
  const transition = async phase => {
    report.stage = phase;
    await page.evaluate(name => globalThis.ui.phase(name), phase);
  };
  const typeAtEnd = async (container, text, newLine = false) => {
    await page.locator(container + ' .CodeMirror').click();
    await page.keyboard.press('Control+End');
    if (newLine) await page.keyboard.press('Enter');
    await page.keyboard.type(text);
  };
  const click = id => page.locator('#' + id).click();
  await transition('setup');
  await typeAtEnd('#resident', value.resident);
  await check('resident-input', value.resident, value.initialDraft, false, 0);
  for (const [index, phase] of phases.slice(1,5).entries()) {
    await transition(phase);
    await click('preview');
    await check(phase, value.resident, value.initialDraft, false, index + 1);
    if (scored) report.samples.push(await collectSample(cdp, phase, index, settings.settleMs));
  }
  await transition('followup');
  await delay(settings.extraFollowupMs);
  if (scored) {
    report.samples.push(await collectSample(cdp, 'followup', 3, settings.settleMs));
    Object.assign(report, await page.evaluate(() => globalThis.ui.end()));
    report.terminalReadAt = utc();
  }
  await check('followup', value.resident, value.initialDraft, false, 4);
  await transition('reopen');
  const edited = value.resident + value.append;
  await typeAtEnd('#resident', value.append);
  await check('resident-continued', edited, value.initialDraft, false, 4);
  await click('open');
  await check('first-open', edited, value.initialDraft, true, 4);
  await typeAtEnd('#panel', value.line, true);
  const first = value.initialDraft + '\n' + value.line;
  await check('first-input', edited, first, true, 4);
  await click('save');
  await check('first-save', edited, first, false, 4);
  await click('open');
  await check('normal-reopen', edited, first, true, 4);
  await typeAtEnd('#panel', value.suffix);
  await check('second-input', edited, first + value.suffix, true, 4);
  await click('save');
  await check('second-save', edited, first + value.suffix, false, 4);
}

async function session(name, built, scored) {
  const on = name.startsWith('on-');
  const started = performance.now();
  const isolation = { server: settings.server, chromiumSandbox: true, headless: true, freshLaunch: true,
    serviceWorkers: settings.serviceWorkers, blocked: [], requests: [], navigations: [] };
  const result = { name, scored, on, scriptDigest, startedAt: utc(), node: process.version,
    stage: 'launch', isolation, hashes: built.hashes, business: [], samples: [], errors: [] };
  const error = (kind, e) => result.errors.push({ kind, stage: result.stage, message: e.message ?? String(e) });
  const server = createServer((req, res) => {
    const payload = built.routes.get(req.url);
    if (payload == null) { res.writeHead(404); res.end(); return; }
    const mime = req.url === '/' ? 'text/html' : req.url.endsWith('.css') ? 'text/css' : 'text/javascript';
    res.writeHead(200, { 'Content-Type': mime + '; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'none'" });
    res.end(payload);
  });
  let browser;
  const execute = async () => {
    await new Promise((ok, fail) => server.once('error', fail).listen(0, settings.server, ok));
    const origin = 'http://' + settings.server + ':' + server.address().port;
    isolation.origin = origin;
    browser = await chromium.launch({ executablePath: settings.executablePath, headless: settings.headless,
      chromiumSandbox: settings.chromiumSandbox, timeout: settings.maxUIWaitMs,
      args: ['--enable-automation','--disable-background-networking','--disable-extensions','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    result.browser = { version: browser.version(), executablePath: settings.executablePath };
    assert.equal(result.browser.version, settings.browser);
    const context = await browser.newContext({ viewport: settings.viewport, locale: settings.locale,
      timezoneId: settings.timezoneId, serviceWorkers: settings.serviceWorkers });
    context.setDefaultTimeout(settings.maxUIWaitMs);
    context.setDefaultNavigationTimeout(settings.maxUIWaitMs);
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && built.routes.has(url.pathname)) {
        isolation.requests.push(url.pathname);
        return route.continue();
      }
      isolation.blocked.push(url.origin + url.pathname);
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.on('pageerror', e => error('page', e));
    page.on('console', m => { if (m.type() === 'error') error('console', m.text()); });
    page.on('crash', () => error('crash', 'Page crashed'));
    page.on('framenavigated', frame => { if (frame === page.mainFrame()) isolation.navigations.push(frame.url()); });
    const cdp = await context.newCDPSession(page);
    const { arguments: args } = await cdp.send('Browser.getBrowserCommandLine');
    const profile = args.find(a => a.startsWith('--user-data-dir='))?.slice('--user-data-dir='.length);
    assert.ok(profile);
    isolation.profile = slash(relative(root, profile));
    isolation.noSandboxFlag = args.includes('--no-sandbox');
    isolation.extensionsDisabled = args.includes('--disable-extensions');
    assert.equal(isolation.noSandboxFlag, false);
    assert.ok(isolation.extensionsDisabled);
    assert.ok(isolation.profile.startsWith('local-temp/'));
    if (scored) await cdp.send('HeapProfiler.enable');
    result.stage = 'navigation';
    await page.goto(origin + '/', { waitUntil: 'load' });
    await page.bringToFront();
    await exercise(page, cdp, result, scored);
    assert.deepEqual(isolation.navigations, [origin + '/']);
    assert.equal(isolation.blocked.length, 0);
    assert.equal(context.pages().length, 1);
    await context.close();
    await browser.close();
    isolation.profileRemoved = !existsSync(profile);
    browser = undefined;
  };
  try { await withDeadline(execute(), settings.maxSessionMs, 'Session ' + name); }
  catch (e) { error('execution', e); }
  finally {
    if (browser) await browser.close().catch(e => error('cleanup', e));
    server.closeAllConnections();
    server.close();
  }
  result.elapsedMs = Math.round(performance.now() - started);
  result.finishedAt = utc();
  if (result.elapsedMs > settings.maxSessionMs) error('timeout','Over session budget');
  if (on && result.journal) {
    const attempt = (field, action) => {
      try { result[field] = action(); } catch (e) { error(field, e); }
    };
    attempt('sources', () => verifyWrites(result.journal, built.sites, built.bundle, file => readFileSync(join(app, file), 'utf8')));
    attempt('projection', () => projection(result.counts, result.report, result.journal));
    if (result.sources) attempt('prediction', () => assessOwnership(result.journal, result.sources, result.facts));
  }
  result.status = result.errors.length ? 'failed' : 'completed';
  return result;
}

function validate(receipts) {
  const profiles = new Set(receipts.map(r => r.isolation.profile));
  const sessions = receipts.map(r => {
    const checks = {
      business: r.business.length === 13 && r.business.every(item => item.pass),
      noErrors: r.errors.length === 0, digest: r.scriptDigest === scriptDigest,
      singlePage: r.isolation.navigations.length === 1 && new Set(r.business.map(b => b.state.pageId)).size === 1,
      isolation: r.isolation.blocked.length === 0 && r.isolation.extensionsDisabled && !r.isolation.noSandboxFlag,
      elapsed: r.elapsedMs <= settings.maxSessionMs,
      actualBrowser: r.browser?.version === settings.browser,
      samples: r.samples.length === 5 && r.samples.every((s, i) => s.forcedGC && s.phase === phases[i+1] && s.cycle === Math.min(i,3)),
      identities: r.facts?.length === 10 && new Set(r.facts.map(f => f.objectId)).size === 10 &&
        new Set(r.facts.map(f => f.label)).size === 10 && r.facts.every(f => f.phase === phases[f.generation] &&
          f.role === ['companion','warmup','retired','retired','retired'][f.generation] &&
          f.ended === !!f.generation && typeof f.alive === 'boolean' && f.opening.attached &&
          (!f.ended || (f.closure.generation === f.generation && f.closure.detached && f.closure.restored &&
           f.closure.panelHidden && f.closure.noEditor && f.closure.saved && f.closure.trusted))),
      companion: r.facts?.filter(f => f.role === 'companion' && f.alive).length === 2,
      observer: r.on ? !!(r.projection && r.prediction && r.report && r.counts && r.sources &&
        r.journal?.rows.length === 10 && r.journal.errors === 0 &&
        r.journal.rows.every(row => r.facts.some(f => f.label === row.label && f.alive === row.alive &&
          f.objectId === row.objectId && f.phase === row.phase))) : !r.journal && !r.prediction
    };
    return { name: r.name, valid: Object.values(checks).every(Boolean), checks };
  });
  return { sessions, profileCount: profiles.size, valid: profiles.size === 6 && sessions.every(s => s.valid) };
}

const attemptPaths = () => [...walk(evidence), ...(existsSync('ui-checks') ? walk('ui-checks') : [])].map(slash);
function sealLines() {
  return [scriptName,'tools.json','reproduce.md','PROCEDURE.md',...Object.keys(read('tools.json')),...attemptPaths()]
    .map(path => digest(path) + '  ' + path + '\n').join('');
}
function setupTemp() {
  const temp = resolve('local-temp');
  mkdirSync(temp, { recursive: true });
  process.env.TEMP = process.env.TMP = temp;
}

if (command === 'ui') {
  assert.ok(!existsSync(evidence));
  setupTemp();
  mkdirSync('ui-checks', { recursive: true });
  const file = 'ui-checks/' + randomUUID() + '.json';
  const ui = await session('ui-only', await build(false, false), false);
  json(file, ui);
  console.log(file, ui.status, ui.business.length, ui.errors, ui.business.at(-1));
  if (ui.status !== 'completed') process.exitCode = 1;
} else if (command === 'freeze') {
  const plan = { frozenAt: utc(), ...inputs() };
  mkdirSync(evidence);
  json(planFile, plan);
  console.log({ frozenAt: plan.frozenAt, scriptDigest, planDigest: digest(planFile), toolsManifest: plan.toolsManifest });
} else if (command === 'measure') {
  const { frozenAt, ...plan } = read(planFile);
  assert.deepEqual(plan, inputs());
  assert.ok(!existsSync('SHA256SUMS'));
  json('evidence/started.json', { command: 'node run.mjs measure', startedAt: utc(), scriptDigest, frozenAt, planDigest: digest(planFile) });
  setupTemp();
  const builds = { off: await build(false,true), on: await build(true,true) };
  for (const [arm, built] of Object.entries(builds)) {
    save('evidence/' + arm + '.js', built.bundle);
    json('evidence/' + arm + '-build.json', { hashes: built.hashes, sites: built.sites });
  }
  save('evidence/probe.js', builds.on.routes.get('/probe.js'));
  save('evidence/host.js', builds.off.routes.get('/host.js'));
  assert.equal(builds.on.hashes['/host.js'], builds.off.hashes['/host.js']);
  for (const name of order) {
    const result = await session(name, builds[name.split('-')[0]], true);
    json('evidence/' + name + '.json', result);
    console.log(name, result.status, result.elapsedMs, 'ms', result.errors);
  }
  const validation = validate(order.map(name => read('evidence/' + name + '.json')));
  json('evidence/verification.json', { checkedAt: utc(), ...validation });
  assert.deepEqual(plan, inputs());
  save('SHA256SUMS', sealLines());
  console.log('sealed', digest('SHA256SUMS'), 'validation', validation.valid);
  if (!validation.valid) process.exitCode = 1;
} else if (command === 'verify') {
  assert.equal(readFileSync('SHA256SUMS','utf8'), sealLines());
  const { frozenAt, ...plan } = read(planFile);
  assert.deepEqual(plan, inputs());
  const { checkedAt, ...expected } = read('evidence/verification.json');
  const validation = validate(order.map(name => read('evidence/' + name + '.json')));
  assert.deepEqual(validation, expected);
  console.log({ scriptDigest, frozenAt, checkedAt, manifest: digest('SHA256SUMS'), integrity: true, validation });
  if (!validation.valid) process.exitCode = 1;
} else throw Error('Select ui, freeze, measure or verify');

