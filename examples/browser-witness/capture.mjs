import { chromium } from 'playwright-core';
import { createHash, randomUUID } from 'node:crypto';
import { openSync, writeSync, closeSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { findBrowser } from '../../src/config.mjs';
import { prepareAssets } from '../ranking-quality/assets.mjs';
import { installWorkload } from '../ranking-quality/workloads.mjs';
import { installBrowserControl } from './controls.mjs';
import { registrations } from './collector.mjs';

const directory = resolve(process.argv[2] ?? 'runs/browser-witness');
const planBytes = await readFile(new URL('./plan.json', import.meta.url));
const plan = JSON.parse(planBytes);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const assets = await prepareAssets(resolve(process.argv[3] ?? 'runs/quality-assets'));
await mkdir(resolve(directory, '..'), { recursive: true });
await mkdir(directory);
const browser = await chromium.launch({ executablePath: await findBrowser(), chromiumSandbox: true, headless: true });
const freeze = { baseline: plan.baseline, browser: browser.version(), node: process.version, planSha256: digest(planBytes),
  assets: Object.fromEntries(Object.entries(assets).map(([id, asset]) => [id, asset.sha256])), cases: [] };
async function capture(spec) {
  const folder = join(directory, spec.id);
  await mkdir(folder);
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', route => route.abort());
  try {
    const page = await context.newPage();
    await page.setContent('<!doctype html><html><body></body></html>');
    const packages = spec.workload.startsWith('ol-') ? [spec.workload === 'ol-before' ? 'ol-10.10.0' : 'ol-10.11.0']
      : spec.workload.startsWith('choices-') ? ['vue-2.7.16', 'choices.js-3.0.3'] : [];
    for (const pkg of packages) await page.addScriptTag({ content: assets[pkg].source });
    await page.evaluate(spec.kind === 'real-library' ? installWorkload : installBrowserControl, spec.workload);
    const cdp = await context.newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    const epochId = randomUUID(), points = [], files = {};
    const version = await cdp.send('Browser.getVersion');
    const profile = { product: version.product, jsVersion: version.jsVersion, revision: version.revision };
    const rootExpressions = [spec.kind === 'real-library' ? 'document' : 'qualityEventRoot'];
    const inventory = [];
    async function take(phase, cycle) {
      const path = phase + '-' + cycle + '.heapsnapshot';
      // A discarded identity-primer snapshot assigns IDs before the first inventory.
      // No remote observation handle survives either bracket.
      await cdp.send('HeapProfiler.collectGarbage');
      await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
      const before = phase === 'target' ? null : await registrations(cdp, rootExpressions);
      const fd = openSync(join(folder, path), 'wx');
      const chunk = ({ chunk }) => writeSync(fd, chunk);
      cdp.on('HeapProfiler.addHeapSnapshotChunk', chunk);
      try {
        await cdp.send('HeapProfiler.collectGarbage');
        await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
      } finally { cdp.off('HeapProfiler.addHeapSnapshotChunk', chunk); closeSync(fd); }
      files[path] = digest(await readFile(join(folder, path)));
      if (phase !== 'target') {
        const after = await registrations(cdp, rootExpressions);
        points.push({ phase, cycle, path, epochId });
        inventory.push({ phase, cycle, snapshotSha256: files[path], before, after });
      }
      return path;
    }
    async function objectId(expression) {
      const group = 'transient-checkpoint-read';
      try {
        const { result } = await cdp.send('Runtime.evaluate', { expression, objectGroup: group });
        const { heapSnapshotObjectId } = await cdp.send('HeapProfiler.getHeapObjectId', { objectId: result.objectId });
        const id = Number(heapSnapshotObjectId);
        if (!Number.isSafeInteger(id) || id <= 0) throw Error('No recorded object identity');
        return id;
      } finally { await cdp.send('Runtime.releaseObjectGroup', { objectGroup: group }); }
    }
    const baseline = await take('baseline', 0);
    const rootIds = [await objectId('qualityWorkspace'), ...inventory[0].before.map(root => root.rootId)];
    let target, labelId;
    for (let cycle = 1; cycle <= plan.cycles; cycle++) {
      await page.evaluate(() => qualityMount());
      if (cycle === spec.labelCycle) {
        target = await take('target', cycle);
        labelId = await objectId('qualityMounted()');
      }
      await page.evaluate(() => qualityClose());
      await take('back', cycle);
    }
    await page.evaluate(() => qualityFollowup());
    const final = await take('followup', plan.cycles);
    // This oracle inspects survival independently of the candidate selector.
    const snapshot = JSON.parse(await readFile(join(folder, final), 'utf8'));
    const fields = snapshot.snapshot.meta.node_fields;
    let present = false;
    for (let i = fields.indexOf('id'); i < snapshot.nodes.length; i += fields.length) {
      if (snapshot.nodes[i] === labelId) { present = true; break; }
    }
    const oracle = { labelId, present, predictedPresence: spec.expectedFinalPresence, positive: spec.positive,
      labelCycle: spec.labelCycle, measurement: 'Mounted object ID read after the target heap; CDP handle released before close.' };
    const series = { schemaVersion: '0.1.0', identity: { kind: 'same-isolate', asserted: true, epochId,
      statement: 'One fresh browser context, one unbroken CDP session and serial checkpoints.' }, rootIds, points, selection: plan.selection,
      listenerInventory: { version: 1, authority: 'caller-collected-cdp', epochId, profile, checkpoints: inventory } };
    await save(join(folder, 'series.json'), series);
    const { listenerInventory, ...heapOnly } = series;
    await save(join(folder, 'heap-only.json'), heapOnly);
    await save(join(folder, 'oracle.json'), oracle);
    for (const name of ['series.json', 'heap-only.json', 'oracle.json']) files[name] = digest(await readFile(join(folder, name)));
    return { id: spec.id, status: present === spec.expectedFinalPresence ? 'frozen' : 'oracle-mismatch', files, triple: [baseline, target, final] };
  } finally { await context.close(); }
}
try {
  for (const spec of plan.cases) {
    try { freeze.cases.push(await capture(spec)); }
    catch (error) { freeze.cases.push({ id: spec.id, status: 'capture-failed', error: error.message }); }
    console.log(spec.id, freeze.cases.at(-1).status, freeze.cases.at(-1).error ?? '');
  }
} finally { await browser.close(); }
await save(join(directory, 'freeze.json'), freeze);
console.log(join(directory, 'freeze.json'));
