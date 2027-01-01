// Local synthetic control. Only the exporter's completion and release policy varies.
import assert from 'node:assert/strict';
import { getHeapSnapshot } from 'node:v8';
import { buffer } from 'node:stream/consumers';
import { setImmediate as turn } from 'node:timers/promises';
import { readFileSync } from 'node:fs';
import { sha256 } from '../../src/heap-identity.mjs';
import { censusObjects } from '../../src/snapshot-growth.mjs';
import { buildIncomingIndex } from '../../src/incoming-index.mjs';
import { ExportPanel, pendingExports } from './panel.ts';

assert.equal(typeof global.gc, 'function', 'Use node --expose-gc');
const listeners = new Set();
let ticks = 0;
const sibling = { render: () => 'B-' + ticks };
const onB = () => ticks++;
listeners.add(onB);
pendingExports.set('B', sibling);

function openAndClose() {
  const target = new ExportPanel(), weak = new WeakRef(target);
  const cleanup = { calls: 0, removedExact: false };
  let callback;
  target.showAndClose({
    subscribe(fn) {
      listeners.add(fn);
      callback = new WeakRef(fn);
      return { unsubscribe() {
        cleanup.calls++;
        cleanup.removedExact = listeners.delete(fn);
        assert.ok(!listeners.has(fn));
      } };
    },
    ping
  });
  assert.equal(target.updates, 1);
  assert.equal(pendingExports.get('A'), target);
  assert.deepEqual(cleanup, { calls: 1, removedExact: true });
  return { weak, callback, cleanup };
}

function ping() {
  const before = ticks;
  for (const fn of listeners) fn();
  assert.equal(ticks, before + 1);
  assert.equal(pendingExports.get('B'), sibling);
  assert.equal(sibling.render(), 'B-' + ticks);
}

// Take the snapshot before deref, and never retain raw heaps between samples.
async function sample({ weak, callback }) {
  for (let i = 0; i < 3; i++) { await turn(); global.gc(); }
  const bytes = await buffer(getHeapSnapshot());
  const heap = JSON.parse(bytes);
  const panel = censusObjects(heap).get('["object","ExportPanel"]');
  const current = weak.deref(), alive = current !== undefined;
  assert.equal(panel?.count ?? 0, Number(alive));
  assert.equal(callback.deref(), undefined);
  assert.equal(pendingExports.has('A'), alive);
  assert.equal(pendingExports.get('A'), current);
  assert.deepEqual([...listeners], [onB]);
  ping();
  let path = null;
  if (alive) {
    assert.equal(current.updates, 1);
    const [id] = panel.exampleNodeIds;
    const graph = buildIncomingIndex(heap);
    const owners = [];
    for (const e of graph.incomingEdges(id)) {
      if (e.type !== 'internal') continue;
      for (const table of graph.incomingEdges(e.source.id)) {
        if (table.type === 'internal' && table.nameOrIndex === 'table' && table.source.name === 'Map')
          owners.push([table.source.id, 'table', e.source.id, e.nameOrIndex, id]);
      }
    }
    assert.equal(owners.length, 1);
    path = owners[0];
  }
  return { alive, mapPath: path, callbackGone: true, siblingReply: sibling.render(), sha256: sha256(bytes) };
}

function complete() {
  const response = pendingExports.get('A').render();
  assert.equal(response, 'page-1');
  return response;
}
function release({ weak }) {
  assert.ok(pendingExports.has('A') && pendingExports.get('A') === weak.deref());
  assert.ok(pendingExports.delete('A'));
  assert.deepEqual([...pendingExports.keys()], ['B']);
}

async function run(policy) {
  const witness = openAndClose();
  const deferred = policy === 'deferred';
  let response = deferred ? null : complete();
  if (policy === 'on-time') release(witness);
  const afterClose = { response, ...await sample(witness) };
  afterClose.boundary = !afterClose.alive ? 'released' : response === null ? 'export-pending' : 'past-completion';
  assert.equal(afterClose.alive, policy !== 'on-time');
  // Wait-only challenge. Do not let an earlier deref pin the next sample.
  for (let i = 0; i < 3; i++) { await turn(); global.gc(); }
  const afterWait = Boolean(witness.weak.deref());
  assert.equal(afterWait, afterClose.alive);
  if (deferred) response = complete();
  if (policy !== 'on-time') release(witness);
  const afterRelease = { response, ...await sample(witness) };
  assert.equal(afterRelease.alive, false);
  return { policy, cleanup: witness.cleanup, afterClose, afterWait, afterRelease };
}

const rows = [];
for (const mode of ['stale', 'on-time', 'deferred']) rows.push(await run(mode));
console.log(JSON.stringify({ node: process.version, v8: process.versions.v8,
  source: sha256(readFileSync(new URL('./panel.ts', import.meta.url))),
  driver: sha256(readFileSync(new URL(import.meta.url))), gcTurns: 3, rows }, null, 2));
