import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { findBrowser } from '../../src/config.mjs';

const browser = await chromium.launch({ executablePath: await findBrowser(), chromiumSandbox: true, headless: true });
try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', route => route.abort());
  const page = await context.newPage();
  await page.evaluate(() => {
    class Subject {
      count = 0;
      call() { this.count++; }
      make() { return () => this.call(); }
    }
    const bound = new Subject(), lexical = new Subject();
    const a = bound.call.bind(bound), b = lexical.make();
    document.addEventListener('probe-bound', a);
    document.addEventListener('probe-lexical', b);
    const child = document.body.appendChild(document.createElement('button'));
    child.addEventListener('probe-child', () => {});
    globalThis.probeState = { bound, lexical, a, b };
  });
  const cdp = await context.newCDPSession(page);
  const profile = await cdp.send('Browser.getVersion');
  await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  const group = 'edge-calibration';
  const handle = async expression => (await cdp.send('Runtime.evaluate', { expression, objectGroup: group })).result.objectId;
  const id = async objectId => Number((await cdp.send('HeapProfiler.getHeapObjectId', { objectId })).heapSnapshotObjectId);
  const owner = await handle('document');
  const ownerBackend = (await cdp.send('DOM.describeNode', { objectId: owner })).node.backendNodeId;
  const get = async () => (await cdp.send('DOMDebugger.getEventListeners', { objectId: owner, depth: 1, pierce: false })).listeners.filter(l => l.backendNodeId === ownerBackend);
  const entries = await get();
  const controls = [];
  for (const [type, field] of [['probe-bound','a'], ['probe-lexical','b']]) {
    const entry = entries.find(item => item.type === type);
    const originalId = await id(entry.originalHandler.objectId), handlerId = await id(entry.handler.objectId);
    assert.equal(originalId, await id(await handle('probeState.' + field)));
    const { internalProperties } = await cdp.send('Runtime.getProperties', { objectId: entry.originalHandler.objectId, ownProperties: true });
    const names = internalProperties.map(p => p.name);
    if (field === 'a') {
      assert.notEqual(handlerId, originalId);
      assert.equal(await id(internalProperties.find(p => p.name === '[[BoundThis]]').value.objectId), await id(await handle('probeState.bound')));
    } else assert.ok(names.includes('[[Scopes]]'));
    controls.push({ type, originalMatchesRegistered: true, handlerEqualsOriginal: originalId === handlerId, internalProperties: names });
  }
  assert.ok(!entries.some(item => item.type === 'probe-child'));
  const evidence = await page.evaluate(() => {
    const s = probeState;
    const dispatch = () => {
      document.dispatchEvent(new Event('probe-bound'));
      document.dispatchEvent(new Event('probe-lexical'));
      return [s.bound.count, s.lexical.count];
    };
    const active = dispatch();
    document.removeEventListener('probe-bound', s.a);
    document.removeEventListener('probe-lexical', s.b);
    return [active, dispatch()];
  });
  assert.deepEqual(evidence, [[1,1],[1,1]]);
  assert.ok(!(await get()).some(l => ['probe-bound','probe-lexical'].includes(l.type)));
  await cdp.send('Runtime.releaseObjectGroup', { objectGroup: group });
  const result = { product: profile.product, revision: profile.revision, jsVersion: profile.jsVersion, controls, dispatchCounts: evidence,
    documentInventoryAfterRemoval: 0, descendantExcluded: true };
  await writeFile(process.argv[2], JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log('Registration identity, bound receiver, lexical dispatch and removal verified.');
} finally { await browser.close(); }
