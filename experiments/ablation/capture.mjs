import { once } from 'node:events';
import { join } from 'node:path';
import { writeHeapSnapshot } from 'node:v8';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { heapBridge, settle, window } from '../collaboration/runtime.mjs';

const [kind, arm, folder, extra] = process.argv.slice(2);
assert.ok(['before', 'fixed'].includes(arm) && process.send);
assert.ok(['document', 'slot', 'provider', 'cut-first', 'export-first'].includes(kind));
const defer = ['cut-first', 'export-first'].includes(kind);
async function create() {
  if (kind === 'provider') {
    window.close();
    const { providerPair } = await import('../provider-transfer/paired.mjs');
    return providerPair(arm);
  }
  const { documentPair, propertyPair } = await import('../collaboration/paired.mjs');
  return kind === 'slot' ? propertyPair(arm) : documentPair(arm);
}
const fixture = await create();
let next;
const { inspector, heapId } = await heapBridge(false);
const oracle = { subjects: {}, phases: {} };
function alive() {
  return Object.fromEntries(Object.entries(fixture.subjects).map(([name, refs]) =>
    [name, { receiver: !!refs.receiver.deref(), victim: !!refs.victim.deref() }]));
}
async function identify() {
  for (const [name, refs] of Object.entries(fixture.subjects)) {
    oracle.subjects[name] = { receiver: await heapId(refs.receiver.deref()), victim: await heapId(refs.victim.deref()) };
    assert.ok(oracle.subjects[name].receiver && oracle.subjects[name].victim);
  }
}
function ledger(rows) {
  return rows.map(({ token, scope, active, release }) => ({ token, scope, active, release }));
}
async function stage(phase) {
  const check = fixture.check();
  if (next) check.unrelatedEditable = next.check();
  await settle();
  writeHeapSnapshot(join(folder, phase + '.heapsnapshot'));
  const rows = await fixture.sample(heapId);
  if (phase === 'O') await identify();
  await inspector.post('Runtime.releaseObjectGroup', { objectGroup: 'ids' });
  const before = alive();
  const message = once(process, 'message');
  // The process deciding the cut receives no functional checks, evaluation IDs,
  // scope tags, destruction records, or observations from later checkpoints.
  process.send({ phase, rows: rows.map(({ scope, release, ...rest }) => rest) });
  const [order] = await message;
  await settle();
  const sham = alive(), steps = [];
  for (const token of order) {
    let veto = null;
    try { fixture.detach(token); } catch (e) { veto = e.message; }
    await settle();
    const active = (await fixture.sample(async () => null)).find(r => r.token === token)?.active;
    steps.push({ token, veto, active, alive: alive() });
  }
  await settle();
  const after = alive();
  const postCheck = fixture.check();
  if (next) postCheck.unrelatedEditable = next.check();
  oracle.phases[phase] = { ledger: ledger(rows), check, before, sham, steps, after, postCheck };
}

try {
  fixture.open('a');
  fixture.open('b');
  await stage('O');
  fixture.close('a');
  await stage('S');
  fixture.close('b', defer);
  await stage('L');
  if (extra === '--next') {
    const { nextSurface } = await import('../collaboration/paired.mjs');
    next = await nextSurface(kind, arm);
    await stage('N');
  }
  if (defer) {
    const text = fixture.finish();
    oracle.exportedCharacters = text.length;
    await stage('X');
  }
  writeFileSync(join(folder, 'oracle.json'), JSON.stringify(oracle, null, 2) + '\n', { flag: 'wx' });
} finally {
  inspector.disconnect();
  next?.dispose();
  fixture.dispose();
  process.disconnect();
}
