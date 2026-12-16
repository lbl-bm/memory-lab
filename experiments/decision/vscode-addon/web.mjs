import { chromium } from 'playwright-core';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { findBrowser, hash } from '../../../src/config.mjs';
import { withDeadline } from '../../../src/deadline.mjs';
import { projection, assessOwnership } from '../../../src/ownership-report.mjs';
import assert from 'node:assert/strict';

export function bundle(repo, sha, version, writes = false) {
  const root = resolve('runs', sha);
  const tool = resolve('runs/oss-tools', 'node-v' + version + '-win-x64', 'node.exe');
  const out = mkdtempSync(resolve('runs', 'oss-build-'));
  try {
    const data = JSON.parse(execFileSync(tool, [join(import.meta.dirname, 'build.mjs'), root, repo, sha, out, ...(writes ? ['--writes'] : [])],
      { encoding: 'utf8', timeout: 180000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }));
    const app = { root, src: join(root, 'src'), layout: data.layout, workerPath: data.workerPath, data };
    if (writes) {
      const bytes = readFileSync(join(out, 'sites.json'));
      app.sites = JSON.parse(bytes);
      data.registry = { sha256: hash(bytes), size: app.sites.length };
    }
    for (const [name, expected] of Object.entries(data.hashes)) {
      app[name] = readFileSync(join(out, name));
      assert.equal(hash(app[name]), expected);
    }
    return app;
  } finally {
    rmSync(out, { recursive: true, maxRetries: 3, retryDelay: 250 });
  }
}

export async function session(app, row, runtime, budget, fn) {
  const id = row.id;
  row.missing = [];
  row.blocked = 0;
  row.pageErrors = 0;
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    if (path === '/observer.mjs') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(readFileSync(new URL('../../../src/resource-observer.mjs', import.meta.url)));
    if (path === '/ownership.mjs') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(readFileSync(new URL('../../../src/ownership-observer.mjs', import.meta.url)));
    if (path === '/meter.mjs') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(readFileSync(new URL('../../../src/observation-meter.mjs', import.meta.url)));
    if (path === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(
      '<!doctype html><html style="height:100%"><link rel="icon" href="data:,"><link rel="stylesheet" href="/app.css"><body style="margin:0;height:100%"><script>globalThis.labCase="' + id + '";globalThis._VSCODE_FILE_ROOT=location.origin+"/"</script><script type="module" src="/app.js"></script></body></html>');
    if (path === '/' + app.layout + '.js') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(app.keyboard);
    if (path === '/' + app.workerPath + '.js' && app.worker) return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(app.worker);
    if (path === '/' + app.data.framePath) return res.writeHead(200, { 'Content-Type': 'text/html' }).end(app.frame);
    if (path === '/' + app.data.extPath + '.js') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(app.extension);
    if (path === '/app.js') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(app.js);
    if (path === '/app.css') return res.writeHead(200, { 'Content-Type': 'text/css' }).end(app.css);
    if (/^\/pre\/(index\.html|fake\.html|service-worker\.js)$/.test(path)) {
      return res.writeHead(200, { 'Content-Type': path.endsWith('js') ? 'text/javascript' : 'text/html' })
        .end(readFileSync(join(app.src, 'vs/workbench/contrib/webview/browser', path)));
    }
    if (row.missing.length < 6) row.missing.push(path);
    res.writeHead(404).end();
  });
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({ executablePath: await findBrowser(), chromiumSandbox: true, headless: true });
    const context = await browser.newContext({ viewport: { width: 1500, height: 950 }, serviceWorkers: id === 'VS01' ? 'allow' : 'block' });
    await context.route('**/*', route => {
      const u = new URL(route.request().url());
      const localFrame = /^[a-z0-9]+\.localhost$/.test(u.hostname) && u.port === String(server.address().port) && u.protocol === 'http:';
      if (u.origin === origin || localFrame) return route.continue();
      row.blocked++;
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    row.chrome = browser.version();
    assert.equal(row.chrome, runtime.chrome);
    page.on('pageerror', () => row.pageErrors++);
    await page.goto(origin);
    if (id === 'VS01') await page.getByText('Open Notebook', {exact:true}).last().click();
    await page.waitForFunction(() => globalThis.lab?.ready || globalThis.lab?.error);
    if (await page.evaluate(() => lab.error)) throw Error(await page.evaluate(() => lab.error));
    row.started = true;
    const cdp = await context.newCDPSession(page);
    const isolate = async () => (await cdp.send('Runtime.getIsolateId')).id;
    row.isolate = await isolate();
    await withDeadline(fn(page, cdp), budget, 'actions');
    assert.equal(await isolate(), row.isolate);
    if (row.probe) Object.assign(row, await page.evaluate(() => {
      const { coverage, resources, events, objects } = lab.observer.report();
      if (!lab.meter) return { coverage };
      return { coverage, counts: lab.meter.report(),
        report: { resources: resources.length, events: events.length, objects: objects.length } };
    }));
    if (row.probe && app.sites) {
      row.projection = projection(row.counts, row.report, row.journal);
      const { verifyWrites } = await import('../../../src/write-sites.mjs');
      row.sources = verifyWrites(row.journal, app.sites, app.js, file => readFileSync(join(app.root, file), 'utf8'));
      const [warm, ...returns] = row.cycles;
      row.lifecycle = [
        ...warm.ids.map((label, i) => ({ label, role: i === 0 ? 'live' : 'warmup', phase: 'warmup', alive: row.live.includes(label) })),
        ...returns.map(({ cycle, ids }) => ({ label: ids[1], role: 'retired', phase: 'return-' + cycle,
          ended: row.actions, alive: row.live.includes(ids[1]) })),
      ];
      row.evidence = assessOwnership(row.journal, row.sources, row.lifecycle);
    }
    assert.deepEqual(row.missing, [], 'Missing local asset');
    assert.equal(row.pageErrors, 0, 'Uncaught error in workbench');

  } finally {
    try { await browser?.close(); }
    finally {
      if (server.listening) await new Promise(done => { server.close(done); server.closeAllConnections(); });
    }
  }
}
