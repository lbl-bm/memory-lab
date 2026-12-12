import { buildSync } from 'esbuild';
import { JSDOM } from 'jsdom';
import { SourceMap } from 'node:module';
import { once } from 'node:events';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { writeHeapSnapshot } from 'node:v8';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { observe } from '../collaboration/observe.mjs';
import { window as unused, heapBridge, settle } from '../collaboration/runtime.mjs';
import { install } from './event-probe.mjs';
import { sha256 } from '../../src/heap-identity.mjs';

const [arm, folder, mode] = process.argv.slice(2);
assert.ok(['before', 'after'].includes(arm));
const bare = mode === '--bare';
const base = fileURLToPath(new URL('.', import.meta.url));
const save = (file, data) => writeFileSync(join(folder, file), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const entry = arm + '-provider';
const pkg = JSON.parse(readFileSync(join(base, 'node_modules', entry, 'package.json')));
assert.equal(pkg.version, arm === 'before' ? '1.3.15' : '1.3.16');
const bundle = buildSync({ stdin: { contents:
  'export { WebsocketProvider as Provider } from "./node_modules/' + entry + '/' + pkg.module + '";' +
  'export { Doc, applyUpdate, encodeStateAsUpdate } from "yjs"; export { Awareness } from "y-protocols/awareness";',
  resolveDir: base }, bundle: true, write: false, globalName: 'Lab', platform: 'browser',
  format: 'iife', sourcemap: 'external', outfile: 'transfer.js' });
const script = bundle.outputFiles.find(f => f.path.endsWith('.js'));
const sourceMap = new SourceMap(JSON.parse(bundle.outputFiles.find(f => f.path.endsWith('.map')).text));
const epochId = randomUUID();
unused.close();
const { window: win } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'https://local.invalid' });
let attempts = 0;
class Offline { constructor() { attempts++; throw Error('Transport is disabled'); } }
Object.assign(win, { TextEncoder, TextDecoder, WebSocket: Offline });
win.eval(script.text + '\n//# sourceURL=transfer.js');
const { Doc, Awareness, Provider, applyUpdate, encodeStateAsUpdate } = win.Lab;
const { inspector, heapId } = await heapBridge(bare);
const doc = new Doc(), peer = new Doc(), awareness = new Awareness(doc);
const hooks = bare ? null : observe(doc), events = bare ? null : install(win, sourceMap);
const samples = [], checks = [], points = [], observations = [], registrations = [];
function create(key, shared) {
  const construct = () => new Provider('ws://local.invalid', 'workspace', doc, {
    connect: false, WebSocketPolyfill: Offline, awareness
  });
  return bare ? construct() : hooks.scope('session', key, shared ? 'shared' : 'at-end',
    () => events.scope(key, shared, construct));
}
const live = create('open', true);
function edit(k) {
  doc.getMap('sheet').set(String(k), k);
  applyUpdate(peer, encodeStateAsUpdate(doc));
  assert.equal(peer.getMap('sheet').get(String(k)), k);
  awareness.setLocalStateField('current', k);
  assert.equal(live.awareness.getLocalState().current, k);
  assert.equal(live.doc, doc);
  assert.equal(attempts, 0);
  checks.push(k);
}
function alive() { return samples.map(r => ({ cycle: r.cycle, id: r.id, alive: !!r.weak.deref() })); }
async function snap(phase, cycle) {
  await settle();
  if (bare) return;
  const path = phase + '.heapsnapshot', file = join(folder, path);
  writeHeapSnapshot(file);
  const checkpoint = { phase, cycle, sha256: sha256(readFileSync(file)) };
  points.push({ phase, cycle, path });
  observations.push({ ...checkpoint, observation: await hooks.sample(heapId) });
  registrations.push({ ...checkpoint, observation: await events.sample(heapId) });
  for (const r of samples) r.id ??= await heapId(r.weak.deref());
  const liveId = await heapId(live);
  await inspector.post('Runtime.releaseObjectGroup', { objectGroup: 'ids' });
  return liveId;
}
edit(0);
const liveId = await snap('baseline', 0);
for (let i = 1; i <= 3; i++) {
  const key = 'session-' + i;
  let p = create(key, false);
  samples.push({ cycle: i, weak: new WeakRef(p) });
  edit(i);
  if (i === 3) await snap('target', 3);
  p.destroy();
  hooks?.end(key);
  events?.close(key);
  p = null;
  await settle();
}
edit(4);
await snap('followup', 3);
const natural = { liveId, current: alive(), checks: [...checks], attempts, version: pkg.version,
  bundleSha256: sha256(script.contents) };
if (bare) save('bare.json', natural);
else {
  inspector.disconnect();
  const metadata = { schemaVersion: '0.1.0', epochId, authority: 'asserted',
    statement: 'Registrations created inside one provider construction end with its completed destroy. Open sessions remain shared.' };
  save('series.json', { schemaVersion: '0.1.0', identity: { kind: 'same-isolate', asserted: true,
    statement: 'One continuous V8 isolate.', epochId }, rootIds: [1], points });
  const ledger = { ...metadata, adapter: 'lib0-subscriptions', checkpoints: observations };
  save('owners.json', ledger);
  save('withheld.json', { ...ledger, authority: 'unknown' });
  save('events.json', { ...metadata, adapter: 'jsdom-event-target', checkpoints: registrations });
  save('oracle.json', natural);
  const message = once(process, 'message');
  process.send('ready');
  const [order] = await message;
  await settle();
  const sham = alive(), steps = [];
  for (const id of order) {
    events.detach(id);
    await settle();
    steps.push({ id, current: alive() });
  }
  edit(5);
  save('intervention.json', { sham, steps, attempts, checks });
  process.disconnect();
}
live.destroy(); awareness.destroy(); doc.destroy(); peer.destroy(); win.close();
