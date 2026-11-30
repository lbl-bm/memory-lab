import { chromium } from 'playwright-core';
import { createHash, randomUUID } from 'node:crypto';
import { openSync, writeSync, closeSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { findBrowser } from '../../src/config.mjs';
import { performance } from 'node:perf_hooks';
import { installWorkload } from './workloads.mjs';

if (!process.argv[2]) throw Error('Supply a fresh capture directory');
const directory = resolve(process.argv[2]);
const planBytes = await readFile(new URL('./plan.json', import.meta.url));
const plan = JSON.parse(planBytes);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
await mkdir(directory);
const browser = await chromium.launch({ executablePath: await findBrowser(), chromiumSandbox: true, headless: true });
const freeze = { baseline: plan.r4, browser: browser.version(), node: process.version, planSha256: digest(planBytes),
  cases: [] };
async function capture(spec) {
  const folder = join(directory, spec.id);
  await mkdir(folder);
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', route => route.abort());
  try {
    const page = await context.newPage();
    await page.setContent('<!doctype html><html><body></body></html>');
    const {form, mode, pad, fan} = spec;
    await page.evaluate(installWorkload, {form, mode, pad, fan});
    const cdp = await context.newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    const epochId = randomUUID(), points = [], files = {}, response = [], started=performance.now();
    async function take(phase, cycle) {
      const path = phase + '-' + cycle + '.heapsnapshot';
      const fd = openSync(join(folder, path), 'wx');
      const chunk = ({ chunk }) => writeSync(fd, chunk);
      cdp.on('HeapProfiler.addHeapSnapshotChunk', chunk);
      try {
        await cdp.send('HeapProfiler.collectGarbage');
        await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
      } finally { cdp.off('HeapProfiler.addHeapSnapshotChunk', chunk); closeSync(fd); }
      files[path] = digest(await readFile(join(folder, path)));
      if (phase !== 'target') points.push({ phase, cycle, path, epochId });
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
    const rootIds = [await objectId('qualityWorkspace')];
    let target, labels, interferenceId;
    for (let cycle = 1; cycle <= plan.cycles; cycle++) {
      await page.evaluate(() => qualityMount());
      if (cycle === plan.labelCycle) {
        target = await take('target', cycle);
        interferenceId = await objectId('qualityPressure()');
        labels = [];
        for(let i=0;i<spec.positive.length;i++) labels.push(await objectId('qualityMounted('+i+')'));
      }
      response.push(await page.evaluate(() => qualityClose()));
      await take('back', cycle);
    }
    const lastResponse = await page.evaluate(() => qualityFollowup());
    const final = await take('followup', plan.cycles);
    // This oracle inspects survival independently of the candidate selector.
    const snapshot = JSON.parse(await readFile(join(folder, final), 'utf8'));
    const fields = snapshot.snapshot.meta.node_fields;
    const presentIds = new Set();
    for (let i=fields.indexOf('id');i<snapshot.nodes.length;i+=fields.length) if(labels.includes(snapshot.nodes[i])) presentIds.add(snapshot.nodes[i]);
    const presence = labels.map(id=>presentIds.has(id));
    const ef = snapshot.snapshot.meta.edge_fields;
    const width = fields.length, idField = fields.indexOf('id'), to = ef.indexOf('to_node');
    let pressureOffset = -1, interferenceInDegree = 0;
    for (let i=0; i<snapshot.nodes.length; i+=width) if(snapshot.nodes[i+idField] === interferenceId) { pressureOffset = i; break; }
    if (pressureOffset < 0) throw Error('Missing interferer in followup heap');
    for (let i=to; i<snapshot.edges.length; i+=ef.length) if(snapshot.edges[i] === pressureOffset) interferenceInDegree++;
    const oracle = {labels,presence,positive:spec.positive,response,lastResponse,interferenceId,interferenceInDegree,ms:Math.round(performance.now()-started),
      scope:'First mounted objects; all transient CDP handles released before close. Final heap presence and functional callback deltas scored independently.'};
    const series = { schemaVersion: '0.1.0', identity: { kind: 'same-isolate', asserted: true, epochId,
      statement: 'One fresh browser context, one unbroken CDP session and serial checkpoints.' }, rootIds, points, selection: plan.selection };
    await save(join(folder, 'series.json'), series);
    await save(join(folder, 'oracle.json'), oracle);
    for (const name of ['series.json', 'oracle.json']) files[name] = digest(await readFile(join(folder, name)));
    return { id: spec.id, status: presence.every((v,i)=>v===spec.presence[i] && lastResponse[i]===Number(v)) ? 'frozen' : 'oracle-mismatch', files, triple: [baseline, target, final] };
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

