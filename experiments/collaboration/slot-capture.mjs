import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { writeHeapSnapshot } from 'node:v8';
import { window, heapBridge, settle } from './runtime.mjs';
import { sha256 } from '../../src/heap-identity.mjs';

const [arm, folder, mode] = process.argv.slice(2);
assert.ok(['before', 'fixed'].includes(arm));
const unobserved = mode === '--without-probe', started = performance.now();
const triplet = mode === '--triplet';
const base = new URL('./extensions/' + arm + '/', import.meta.url);
const require = createRequire(new URL('package.json', base));
const { Editor, Extension } = require('@tiptap/core');
const schema = ['document', 'paragraph', 'text'].map(name => require('@tiptap/extension-' + name).default);
const spec = JSON.parse(readFileSync(new URL('cases.json', import.meta.url)))[1][arm];
for (const [file, expected] of [['Extendable', spec.extendableBlob], ['ExtensionManager', spec.managerBlob]]) {
  const source = readFileSync(new URL('node_modules/@tiptap/core/src/' + file + '.ts', base));
  assert.equal(createHash('sha1').update('blob ' + source.length + '\0').update(source).digest('hex'), expected);
}
const { inspector, heapId } = await heapBridge(unobserved);
const save = (name, data) => writeFileSync(join(folder, name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const epochId = randomUUID(), points = [], artifacts = [], checkpoints = [], oracle = [];
const writes = [], ended = new Map();
let active = null, sequence = 0;
function factory(name) {
  const target = Extension.create({ name });
  if (unobserved) return { target, api: target };
  const api = new Proxy(target, {
    set(obj, key, value, receiver) {
      const ok = Reflect.set(obj, key, value, receiver);
      if (!ok || typeof key !== 'string') return ok;
      const frames = new Error().stack.split('\n').slice(2, 5).map(s => s.trim()
        .replace(/(?:file:\/\/)?\/[^()]*\/node_modules\//, '')
        .replace(/(?:file:\/\/)?\/[^()]*\/experiments\//, 'experiments/'));
      for (const row of writes) if (row.target === obj && row.key === key && !row.removed) {
        row.removed = ++sequence; row.releaseFrames = frames;
      }
      if (active && value && typeof value === 'object')
        writes.push({ target: obj, key, ref: new WeakRef(value), frames, ...active, added: ++sequence, removed: null });
      return ok;
    }
  });
  return { target, api };
}
const main = factory('viewTools'), other = factory('sessionTools');
function open(factory, scope, release) {
  const element = document.createElement('div');
  document.body.append(element);
  active = { scope, release };
  const extension = factory.api.extend({ addOptions() { return { surface: () => element }; } });
  active = null;
  const editor = new Editor({ element, extensions: [...schema, extension] });
  assert.ok(editor.commands.insertContent('<p>draft</p>'));
  assert.equal(extension.options.surface(), element);
  return { editor, element, extension, scope };
}
function close(view) {
  view.editor.destroy(); view.element.remove();
  ended.set(view.scope, ++sequence);
  assert.equal(view.element.isConnected, false);
  oracle.push({ scope: view.scope, link: main.target.child === view.extension,
    extension: new WeakRef(view.extension), element: new WeakRef(view.element) });
}
const live = open(other, 'persistent', 'shared');
function usePeer() {
  assert.ok(live.editor.commands.insertContent('!'));
  assert.ok(live.editor.getText().includes('!') && live.element.isConnected && other.target.child === live.extension);
  return true;
}
function states() {
  return oracle.map(({ scope, link, extension, element, id, elementId }) =>
    ({ scope, link, extension: !!extension.deref(), element: !!element.deref(), id, elementId }));
}
async function capture(phase, cycle) {
  await settle();
  if (unobserved || (triplet && phase === 'back')) return;
  const name = phase + '-' + cycle + '.heapsnapshot', path = join(folder, name);
  writeHeapSnapshot(path);
  const bytes = readFileSync(path), digest = sha256(bytes);
  if (phase !== 'back' || cycle === 3) artifacts.push({ phase: phase === 'back' ? 'final' : phase,
    kind: 'heap-snapshot', path, bytes: bytes.length, sha256: digest });
  if (phase !== 'target' || triplet) {
    const slots = [];
    for (const { target, ref, ...entry } of writes) {
      const latest = !entry.removed && ref.deref() && Object.getOwnPropertyDescriptor(target, entry.key)?.value === ref.deref();
      slots.push({ ...entry, end: ended.get(entry.scope) ?? null, holder: await heapId(target),
        node: latest ? await heapId(ref.deref()) : null });
    }
    points.push({ phase, cycle, path: name });
    checkpoints.push({ phase, cycle, sha256: digest, slots, sequence });
    for (const row of oracle) {
      row.id ??= await heapId(row.extension.deref());
      row.elementId ??= await heapId(row.element.deref());
    }
  }
  await inspector.post('Runtime.releaseObjectGroup', { objectGroup: 'ids' });
}
await capture('baseline', 0);
const returns = [];
for (let cycle = 1; cycle <= 3; cycle++) {
  let view = open(main, 'view-' + cycle, 'at-end');
  // Give the three-snapshot engine the exact generation present at follow-up.
  if (cycle === 3) await capture('target', cycle);
  close(view); view = null;
  usePeer();
  await capture('back', cycle);
  returns.push(states());
}
await capture('followup', 3);
if (!unobserved) {
  inspector.disconnect();
  save('series.json', { schemaVersion: '0.1.0', identity: { kind: 'same-isolate', asserted: true,
    statement: 'Continuous Node V8 profiling, no restart.', epochId }, points, rootIds: [1] });
  save('owners.json', { schemaVersion: '0.1.0', epochId, adapter: 'persistent-properties',
    authority: 'asserted', statement: 'Persistent factory edges to view-scoped objects end with that view. The peer editor stays live.', checkpoints });
  save('report.json', { runId: epochId, runDir: folder, snapshotIntegrity: 'sha256-v1', status: 'completed',
    captureKind: 'node-v8-jsdom', artifacts });
}
const captureMs = Math.round(performance.now() - started), followup = states();
await settle();
const sham = states();
// Natural replacement, no synthetic write or patch. Leave the new editor open
// while checking the previous generation and the independent active editor.
const next = open(main, 'replacement', 'at-end');
await settle();
save(unobserved ? 'without-probe.json' : 'oracle.json', { core: spec.core, captureMs, returns, followup, sham,
  replaced: states(), peerEditable: usePeer(), replacementEditable: next.editor.commands.insertContent('!') });
next.editor.destroy(); live.editor.destroy(); window.close();
