import { Session } from 'node:inspector/promises';
import { openSync, writeSync, closeSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const [mode, dir] = process.argv.slice(2);
if (!['retained', 'fixed', 'cache', 'filling-cache', 'moved-holder'].includes(mode)) throw Error('Unknown synthetic capture mode');
await mkdir(dir);
class Panel {}
const previews = Array.from({ length: 12 }, () => class Preview {});
const app = globalThis.demoWorkspace = { panels: [], cache: [], previews: [], empty: {} };
if (mode === 'moved-holder') app.archive = [];
const capacity = 2;
const panelCapacity = mode === 'filling-cache' ? 10 : null;
let panelEvictions = 0;
function addPanel() {
  if (panelCapacity !== null && app.panels.length === panelCapacity) {
    app.panels.shift();
    panelEvictions++;
  }
  app.panels.push(new Panel());
}
let evictions = 0;
function openAndClose(cycle) {
  addPanel();
  if (mode === 'fixed' || mode === 'cache') app.panels.pop();
  if (mode !== 'fixed') {
    if (app.cache.length === capacity) { app.cache.shift(); evictions++; }
    app.cache.push(new Panel()); // Shares a prototype with the retained objects.
  }
  if (cycle === 1) for (const Preview of previews) app.previews.push(new Preview());
}

const session = new Session();
session.connect();
const epochId = randomUUID();
const points = [], occupancy = [];
async function snapshot(phase, cycle) {
  const path = phase + '-' + cycle + '.heapsnapshot';
  const fd = openSync(join(dir, path), 'wx');
  const chunk = event => writeSync(fd, event.params.chunk);
  session.on('HeapProfiler.addHeapSnapshotChunk', chunk);
  try {
    await session.post('HeapProfiler.collectGarbage');
    await session.post('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  } finally {
    session.off('HeapProfiler.addHeapSnapshotChunk', chunk);
    closeSync(fd);
  }
  points.push({ phase, cycle, path, epochId });
  occupancy.push({ panels: app.panels.length, cache: app.cache.length });
}

// Read the oracle only after the last snapshot. No target handle can keep an
// object alive at a checkpoint. Only the common workspace root enters the series.
async function idOf(expression) {
  const { result } = await session.post('Runtime.evaluate', { expression, objectGroup: 'post-capture-oracle' });
  const { heapSnapshotObjectId } = await session.post('HeapProfiler.getHeapObjectId', { objectId: result.objectId });
  const id = Number(heapSnapshotObjectId);
  if (!Number.isSafeInteger(id) || id <= 0) throw Error('Missing recorded heap identity');
  return id;
}
try {
  await session.post('HeapProfiler.enable');
  await snapshot('baseline', 0);
  for (let cycle = 1; cycle <= 5; cycle++) {
    openAndClose(cycle);
    await snapshot('back', cycle);
  }
  if (mode === 'moved-holder') app.archive.push(app.panels.shift());
  await snapshot('followup', 5);
  const root = await idOf('demoWorkspace');
  const followupHolder = mode === 'moved-holder' ? 'demoWorkspace.archive' : 'demoWorkspace.panels';
  const firstPanel = app.panels.length ? await idOf(followupHolder + '[0]') : null;
  const cacheIds = [];
  for (let i = 0; i < app.cache.length; i++) cacheIds.push(await idOf('demoWorkspace.cache[' + i + ']'));
  const series = { schemaVersion: '0.1.0', identity: { kind: 'same-isolate', asserted: true, epochId,
    statement: 'One Node process, one inspector session, serial checkpoints after close.' }, rootIds: [root], points };
  await writeFile(join(dir, 'series.json'), JSON.stringify(series, null, 2));
  const oracle = { firstPanel, cacheIds, capacity, evictions, occupancy, panelCapacity, panelEvictions,
    panelHolderId: await idOf('demoWorkspace.panels'), followupHolderId: await idOf(followupHolder), emptyRoot: await idOf('demoWorkspace.empty') };
  // Exercise the same insertion rule beyond the sampled window. The analyzer
  // only receives series.json and its seven immutable snapshots.
  if (mode === 'filling-cache') {
    for (let i = 0; i < 6; i++) addPanel();
    oracle.afterWindow = { additionalInserts: 6, count: app.panels.length, evictions: panelEvictions };
  }
  await writeFile(join(dir, 'oracle.json'), JSON.stringify(oracle, null, 2));
} finally {
  session.disconnect();
}
