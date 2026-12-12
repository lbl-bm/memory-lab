import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { writeHeapSnapshot } from 'node:v8';
import { setTimeout as wait } from 'node:timers/promises';
import { window, heapBridge, settle } from './runtime.mjs';
import * as Y from 'yjs';
import { sha256 } from '../../src/heap-identity.mjs';
import { observe } from './observe.mjs';

const [arm, folder, ...flags] = process.argv.slice(2);
const unobserved = flags.includes('--without-probe');
const triplet = flags.includes('--triplet');
const pendingExport = flags.includes('--pending-export');
let queuedRevision = null;
assert.ok(['before', 'fixed'].includes(arm));
const started = performance.now(), epochId = randomUUID();
const save = (name, data) => writeFileSync(join(folder, name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
// ESM resolutions are local to this disposable process. The host and editor
// extensions are identical. Only the published peer binding changes.
const binding = import.meta.resolve(arm === 'before' ? 'y-tiptap-before' : '@tiptap/y-tiptap');
const hook = registerHooks({ resolve(specifier, context, next) {
  return specifier === '@tiptap/y-tiptap' ? { url: binding, shortCircuit: true } : next(specifier, context);
} });
const { Editor } = await import('@tiptap/core');
const { default: Document } = await import('@tiptap/extension-document');
const { default: Text } = await import('@tiptap/extension-text');
const { default: Paragraph } = await import('@tiptap/extension-paragraph');
const { default: Collaboration } = await import('@tiptap/extension-collaboration');
const { yUndoPluginKey } = await import(binding);
hook.deregister();
const { inspector, heapId } = await heapBridge(unobserved);
const doc = new Y.Doc(), peer = new Y.Doc();
const trace = unobserved ? { scope: (_kind, _id, _release, fn) => fn(), end() {} } : observe(doc);
const oracle = [], histories = [], checkpoints = [], artifacts = [], points = [];
const counts = () => doc._observers.get('destroy')?.size ?? 0;
let peerNotifications = 0, connected = true;
trace.scope('session', 'peer', 'shared', () => doc.on('update', update => {
  if (!connected) return;
  Y.applyUpdate(peer, update, 'local'); peerNotifications++;
}));
async function reconnect() {
  connected = false;
  doc.getMap('presence').set('local', 'pending');
  peer.getMap('presence').set('remote', 'pending');
  assert.equal(doc.getMap('presence').has('remote'), false);
  assert.equal(peer.getMap('presence').has('local'), false);
  await wait(40);
  const remoteUpdate = Y.encodeStateAsUpdate(peer, Y.encodeStateVector(doc));
  const localUpdate = Y.encodeStateAsUpdate(doc, Y.encodeStateVector(peer));
  connected = true;
  Y.applyUpdate(doc, remoteUpdate, 'peer');
  Y.applyUpdate(peer, localUpdate, 'local');
  assert.equal(doc.getMap('presence').get('remote'), 'pending');
  assert.equal(peer.getMap('presence').get('local'), 'pending');
  const element = document.createElement('div');
  document.body.append(element);
  const editor = new Editor({ element, extensions: [Document, Paragraph, Text, Collaboration.configure({ document: doc })] });
  for (let cycle = 1; cycle <= 3; cycle++) assert.ok(editor.getText().includes('edit-' + cycle));
  assert.ok(editor.commands.insertContent('<p>reopened</p>'));
  assert.ok(peer.getXmlFragment('default').toString().includes('reopened'));
  editor.destroy(); element.remove();
  return { delayedTwoWaySync: true, editorReopenedAndReplicated: true };
}
function checkReuse() {
  for (const { map, history, cycle } of histories) {
    history.undo(); assert.equal(map.has('title'), false);
    history.redo(); assert.equal(map.get('title'), cycle);
    assert.equal(peer.getMap(mapName(cycle)).get('title'), cycle);
  }
  peer.getMap('presence').set('revision', peerNotifications);
  Y.applyUpdate(doc, Y.encodeStateAsUpdate(peer, Y.encodeStateVector(doc)), 'peer');
  assert.equal(doc.getMap('presence').get('revision'), peer.getMap('presence').get('revision'));
  return { liveHistories: histories.length, roundTrip: true, peerNotifications };
}
const mapName = cycle => 'section-' + cycle;
function open(cycle) {
  // An application-owned UndoManager, created during the same cycle as an
  // editor-owned one, legitimately survives closing the editing surface.
  trace.scope('document', mapName(cycle), 'shared', () => {
    const map = doc.getMap(mapName(cycle)), history = new Y.UndoManager(map);
    histories.push({ map, history, cycle });
    map.set('title', cycle);
  });
  const before = counts(), element = document.createElement('div');
  document.body.append(element);
  const editor = trace.scope('editor', 'view-' + cycle, 'at-end', () => new Editor({
    element, extensions: [Document, Paragraph, Text, Collaboration.configure({ document: doc })]
  }));
  assert.equal(editor.commands.insertContent('<p>edit-' + cycle + '</p>'), true);
  const text = editor.getText();
  for (let i = 1; i <= cycle; i++) assert.ok(text.includes('edit-' + i));
  assert.equal(peer.getXmlFragment('default').toString(), doc.getXmlFragment('default').toString());
  const manager = yUndoPluginKey.getState(editor.state).undoManager;
  assert.ok(manager.undoStack.length);
  oracle.push({ cycle, before, open: counts(), own: new WeakRef(manager), editor: new WeakRef(editor),
    ...(triplet ? { handler: new WeakRef([...doc._observers.get('destroy')].at(-1)) } : {}) });
  return { editor, element };
}
function close({ editor, element }, cycle) {
  if (pendingExport && cycle === 2) queuedRevision = editor.state;
  editor.destroy(); element.remove(); assert.ok(editor.isDestroyed);
  trace.end('view-' + cycle);
  oracle.at(-1).closed = counts();
}
async function finishExport() {
  await settle();
  const beforeCompletion = live();
  const output = queuedRevision.doc.textContent;
  assert.ok(output.includes('edit-1') && output.includes('edit-2') && !output.includes('edit-3'));
  queuedRevision = null;
  await settle();
  return { beforeCompletion, output, afterCompletion: live() };
}
function live() {
  return oracle.map(({ own, editor, handler, ...row }) => ({ ...row, managerAlive: !!own.deref(), editorAlive: !!editor.deref() }));
}
async function snapshot(phase, cycle) {
  await settle();
  if (unobserved || (triplet && phase === 'back')) return;
  const name = phase + '-' + cycle + '.heapsnapshot', path = join(folder, name);
  writeHeapSnapshot(path);
  const raw = readFileSync(path), digest = sha256(raw);
  const checkpoint = { phase, cycle, sha256: digest };
  if (phase === 'target' || phase === 'baseline' || phase === 'followup' || cycle === 3) {
    artifacts.push({ phase: phase === 'back' ? 'final' : phase, kind: 'heap-snapshot', bytes: raw.length, path, sha256: digest });
  }
  if (phase !== 'target' || triplet) {
    points.push({ phase, cycle, path: name });
    if (cycle === 3) checkpoint.observation = await trace.sample(heapId);
    checkpoints.push(checkpoint);
  }
  for (const row of oracle) {
    row.managerId ??= await heapId(row.own.deref());
    row.editorId ??= await heapId(row.editor.deref());
    row.historyId ??= await heapId(histories[row.cycle - 1].history);
    if (triplet) row.handlerId ??= await heapId(row.handler.deref());
  }
  await inspector.post('Runtime.releaseObjectGroup', { objectGroup: 'ids' });
}
await snapshot('baseline', 0);
for (let cycle = 1; cycle <= 3; cycle++) {
  let view = open(cycle);
  if (cycle === (triplet ? 3 : 1)) await snapshot('target', cycle);
  close(view, cycle); view = null;
  await snapshot('back', cycle);
}
const reuse = checkReuse();
await snapshot('followup', 3);
if (unobserved) {
  save('without-probe.json', { followup: live(), reuse,
    export: pendingExport ? await finishExport() : undefined, reopen: await reconnect() });
} else {
  inspector.disconnect();
  save('series.json', { schemaVersion: '0.1.0', identity: { kind: 'same-isolate', asserted: true,
    statement: 'One Node process, continuous V8 heap profiling across all snapshots.', epochId }, points, rootIds: [1] });
  save('owners.json', { schemaVersion: '0.1.0', epochId, adapter: 'lib0-subscriptions', authority: 'asserted',
    statement: 'Only subscriptions installed by the editor mount belong to the view. Release at completed destroy. Document and session subscriptions outlive it.', checkpoints });
  save('report.json', { runId: epochId, runDir: folder, snapshotIntegrity: 'sha256-v1', status: 'completed',
    captureKind: 'node-v8-jsdom', artifacts });
  const capture = { arm, bindingSha256: sha256(readFileSync(new URL(binding))), node: process.version,
    captureMs: performance.now() - started, reuse, followup: live(),
    ...(triplet ? { reopen: await reconnect() } : {}) };
  save('oracle.json', capture);
  if (process.send) {
    // Rank out-of-process, with no access to this evaluator's labels.
    const message = once(process, 'message');
    process.send({ ready: true });
    const [ids] = await message;
    await settle();
    const sham = live();
    const steps = [], order = [...ids];
    if (order.length >= 3) order.unshift(...order.splice(1, 1));
    for (const id of order) {
      trace.detach([id]);
      await settle();
      steps.push({ detached: id, observed: live(), destroyListeners: counts() });
    }
    if (!ids.length) await settle();
    const after = live();
    save('intervention.json', { detached: order, sham, steps, after, remainingDestroyListeners: counts(),
      export: pendingExport ? await finishExport() : undefined, reuse: checkReuse(), reopen: await reconnect() });
    process.disconnect();
  }
}
for (const { history } of histories) history.destroy();
doc.destroy(); peer.destroy(); window.close();
