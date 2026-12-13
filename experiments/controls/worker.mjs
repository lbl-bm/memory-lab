// No answers or manual contract enter this isolate.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { writeHeapSnapshot } from 'node:v8';
import { basename } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { createHash } from 'node:crypto';

const { config, checkpoints, timeoutMs, capture, cycles, warmup, seed, size } = JSON.parse(readFileSync(0));
const { openExport } = await import('./' + config.revision + '.ts');
const report = { schemaVersion: '0.1.0', status: 'completed', runId: basename(process.cwd()),
  captureKind: 'node-v8-invocations', snapshotIntegrity: 'sha256-v1',
  samples: [], observations: [], artifacts: [] };
const events = [], witnesses = [], rows = [];
let scope = 'session', token = 0, siblingCalls = 0;
const observe = event => { if (config.probe) events.push(event); };
const slots = new Map();
const session = {
  subscribe(callback) {
    const key = ++token;
    slots.set(key, callback);
    observe({ op: 'on', scope, key });
    return { unsubscribe() {
      if (slots.delete(key)) observe({ op: 'off', key });
    } };
  },
  clear() {
    for (const key of slots.keys()) observe({ op: 'off', key });
    slots.clear();
  }
};
const sibling = session.subscribe(() => siblingCalls++);
function ping() {
  const old = siblingCalls;
  for (const callback of slots.values()) callback();
  return siblingCalls === old + 1;
}

class InvocationPage {
  constructor(key, mode) {
    this.key = key;
    this.mode = mode;
    this.cells = Array.from({ length: size }, (_, i) => (key + i) % 97);
    this.deliveries = 0;
  }
  deliver() { this.deliveries++; }
  render() { return this.cells.reduce((n, x) => n + x, 0); }
}
let owner, close, pending;
function allocate(index) {
  scope = index;
  owner = new InvocationPage(seed + index, config.sample);
  witnesses.push(new WeakRef(owner));
}
function start() {
  close = openExport(session, owner);
  const gate = Promise.withResolvers();
  pending = { gate, page: owner, expected: owner.render() };
}
function end() {
  close();
  close = owner = null;
  observe({ op: 'close', scope });
}
function finish() {
  const received = pending.page.render();
  assert.equal(received, pending.expected);
  pending.gate.resolve(received);
  observe({ op: 'complete', scope });
  pending = null;
}
async function completeOrTimeOut() {
  const result = pending.gate.promise.then(response => ({ response, status: 'completed' }));
  if (config.gate === 'ready') setImmediate(finish);
  const abort = new AbortController();
  const timeout = wait(timeoutMs, { response: null, status: 'timeout' }, { signal: abort.signal });
  try { return await Promise.race([result, timeout]); }
  finally { abort.abort(); }
}
function liveness() { return witnesses.map(w => !!w.deref()); }
async function checkpoint(phase, cycle, take = false) {
  const { settleMs, gc } = checkpoints[phase];
  const start = performance.now();
  await wait(settleMs);
  for (let i = 0; i < gc; i++) { await wait(0); global.gc(); }
  report.samples.push({ phase, cycle, settleMs, gc, elapsedMs: performance.now() - start });
  if (take && capture) {
    const path = phase + '-' + cycle + '.heapsnapshot';
    writeHeapSnapshot(path);
    const raw = readFileSync(path);
    report.artifacts.push({ kind: 'heap-snapshot', phase, cycle, path, bytes: raw.length,
      sha256: createHash('sha256').update(raw).digest('hex') });
  }
  return liveness();
}

// A top-level await can retain the loop's final temporary in module registers.
// End the warmup stack frame before any measured lifetime begins.
function warmupCalls() {
  for (let i = 0; i < warmup; i++) {
    const plain = new InvocationPage(seed - i, 'preview');
    openExport(session, plain)();
    assert.ok(plain.render() > 0);
  }
}
try {
  warmupCalls();
  assert.ok(ping());
  if (config.born === 'before') allocate(cycles[0]);
  await checkpoint('baseline', 0, true);
  for (const [i, cycle] of cycles.entries()) {
    if (!owner) allocate(cycle);
    start();
    if (i === 0) await checkpoint('target', cycle, true);
    const during = ping();
    end();
    // The export still legitimately owns this frame during the close sample.
    const closed = await checkpoint(i ? 'back' : 'final', cycle);
    const afterClose = ping();
    const completion = await completeOrTimeOut();
    const afterWait = await checkpoint('back', cycle);
    const afterDeadline = ping();
    const waitPrefix = config.probe ? events.length : null;
    const late = completion.status === 'timeout';
    let response = completion.response;
    if (late) {
      const done = pending.gate.promise;
      setImmediate(finish);
      response = await done;
    }
    const settled = await checkpoint('followup', cycle, i === cycles.length - 1);
    const afterSettle = ping();
    rows.push({ cycle, during, afterClose, afterDeadline, afterSettle, closed, status: completion.status,
      afterWait, settled, response, waitPrefix, prefix: config.probe ? events.length : null });
    report.observations.push({ cycle, action: 'open/close/await', completion: completion.status });
  }
} finally {
  sibling.unsubscribe();
  session.clear();
}
writeFileSync('report.json', JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
process.stdout.write(JSON.stringify({ events: config.probe ? events : null, rows, teardown: slots.size === 0,
  node: process.versions.node, v8: process.versions.v8, flags: process.execArgv }));
