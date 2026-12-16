import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { observationMeter } from '../src/observation-meter.mjs';
import { ownershipObserver, nativeBudget } from '../src/ownership-observer.mjs';
import { assessOwnership, projection } from '../src/ownership-report.mjs';
import { markWrites, verifyWrites, writePlugin } from '../src/write-sites.mjs';
import { installResourceObserver } from '../src/resource-observer.mjs';

const phase = 'return-1';
const retired = [{ label: 7, phase, role: 'retired', ended: true, alive: true }];
const fixture = `class Owner {
  publish(bus) {
    bus.subscribe(() => this.tick());
    this.table.set('never-serialize-this-key', { child: this });
  }
  dispose() { this.table.clear() }
}`;
function instrument(text) {
  const { code, sites } = markWrites(text, 'fixture.ts');
  const build = { initialOptions: {}, onLoad() {} };
  writePlugin('.', []).setup(build);
  return { code: build.initialOptions.banner.js + '\n' + code, sites };
}

test('lookup and argument order, original callback, return, exceptions and lexical this are preserved', () => {
  const { code, sites } = instrument(`
    class Panel extends Base {
      constructor(other) {
        super(other.subscribe(() => this.init()));
        this.other = other;
      }
      run() { return this.other.set(record(), () => this) }
      listen() { this.other.onTick(() => this.run()) }
      skip() { this.other.onTick(function() { return this }); this.other.onTick(() => () => this) }
    }`);
  assert.deepEqual(sites.map(s => s.op), ['set','onTick']);
  const order = [], recorded = [];
  const realm = { __mlWrites: { write(...args) { recorded.push(args); } } };
  const Panel = new Function('globalThis', 'Base', 'record', code + ';return Panel')(realm, class {}, () => order.push('arg'));
  const other = { subscribe() {}, get set() { order.push('get'); return function () { assert.equal(this, other); return 42; }; },
    onTick(fn) { this.fn = fn; } };
  const panel = new Panel(other);
  assert.equal(panel.run(), 42);
  assert.deepEqual(order, ['get','arg']);
  panel.listen();
  assert.equal(recorded[1][3], panel);
  assert.equal(recorded[1][4][0], other.fn);
  other.onTick = () => { throw Error('from application'); };
  assert.throws(() => panel.listen(), /from application/);
  assert.equal(recorded.length, 2);
});

function setup(burst = false) {
  const meter = observationMeter();
  const observer = ownershipObserver(meter);
  const { code, sites } = instrument(fixture);
  const Owner = new Function('globalThis', code + ';return Owner')({ __mlWrites: observer });
  meter.phase(phase);
  const target = new Owner(), bus = { subscribe(fn) { this.channel = { fn }; } };
  target.table = new Map();
  target.publish(bus);
  if (burst) {
    const cache = new Map();
    for (let n = 0; n < 500; n++) {
      const item = {}, fn = () => item, value = { item };
      observer.write({ fn }, 'subscribe', 'busy-listener', item, [fn], 0);
      cache.set(n, value);
      observer.write(cache, 'set', 'busy-map', { cache }, [n, value], 0);
    }
  }
  for (let i = 0; i < 300; i++) observer.write({}, 'subscribe', 'unrelated', {}, [() => {}], 0);
  assert.ok(observer.watch(target, 'o1', 7));
  target.dispose();
  meter.phase('followup');
  const inspect = () => {
    const journal = observer.snapshot();
    const sources = verifyWrites(journal, sites, code, () => fixture);
    return { sources, journal, ...assessOwnership(journal, sources, retired) };
  };
  return { meter, observer, code, sites, bus, target, inspect };
}

test('a burst of paired writes from a hot site cannot evict both ends of an unrelated pair', () => {
  const { inspect } = setup(true);
  const { journal, top } = inspect();
  assert.equal(journal.protected, 2);
  assert.equal(top[0].instances.length, 1);
});

test('pair survives noisy registrations and links the same object through teardown', () => {
  const { inspect, meter } = setup();
  const { journal, sources, top } = inspect();
  assert.equal(top[0].instances.length, 1);
  assert.equal(sources[top[0].site].access, 'this.table.set');
  assert.equal(sources[top[0].holdingSite].access, 'bus.subscribe');
  assert.equal(sources[top[0].ownerEnd].symbol, 'Owner.dispose');
  assert.deepEqual(top[0].instances[0].path, ['channel','fn']);
  assert.equal(journal.rows[0].links[0].after, 'changed');
  assert.ok(meter.report()[phase].writes.subscription.dropped > 0);
  assert.doesNotMatch(JSON.stringify(journal), /never-serialize/);
});

test('a surviving receiver with a different callback is not evidence of the old edge', () => {
  const { inspect, bus } = setup();
  bus.channel.fn = () => {};
  const r = inspect();
  assert.deepEqual(r.top, []);
  assert.ok(r.outcomes[0].reasons.includes('missing-post-close-member'));
});

test('different bytes, altered coordinate, absent bundle ID and ambiguous site all fail closed', () => {
  const { inspect, code, sites } = setup();
  const { journal } = inspect();
  assert.deepEqual(verifyWrites(journal, sites, code, () => fixture + ' '), {});
  assert.deepEqual(verifyWrites(journal, sites.map(x => ({ ...x, line: 19 })), code, () => fixture), {});
  assert.deepEqual(verifyWrites(journal, sites, 'no instrumentation', () => fixture), {});
  assert.throws(() => verifyWrites(journal, [...sites, sites[0]], code, () => fixture), /ambiguous/);
  assert.equal(assessOwnership(journal, {}, retired).outcomes[0].status, 'insufficient-evidence');
});

test('no blame for a live, warm, unidentified or not demonstrably retired object', () => {
  const { journal, sources } = setup().inspect();
  for (const change of [{ role: 'live' }, { role: 'warmup' }, { ended: false }, { label: 10 }, { alive: false }]) {
    const assessment = assessOwnership(journal, sources, [{ ...retired[0], ...change }]);
    assert.deepEqual(assessment.top, []);
  }
  journal.rows[0].links.find(l => l.kind === 'subscription').ids.parent = 'wrong';
  assert.equal(assessOwnership(journal, sources, retired).outcomes[0].status, 'insufficient-evidence');
});

test('protection, native counters and export stay within the shared ceilings after saturation', () => {
  const meter = observationMeter(), observer = ownershipObserver(meter);
  const realm = { EventTarget: class extends EventTarget {}, AbortSignal, setTimeout, clearTimeout, setInterval, clearInterval };
  const native = installResourceObserver({ realm, meter, epochId: 'test', registry: { sites: [] }, ...nativeBudget });
  const targets = Array.from({ length: 400 }, () => new realm.EventTarget());
  meter.phase('warmup');
  for (const target of targets) target.addEventListener('sample', () => {});
  meter.phase(phase);
  for (const target of targets) target.dispatchEvent(new Event('sample'));
  const map = new Map(), set = new Set();
  for (let i = 0; i < 500; i++) {
    const value = { i };
    map.set(i, value);
    set.add(value);
    observer.write(map, 'set', 'save', null, [i, value], 0);
    observer.write(set, 'add', 'insert', null, [value], 0);
    if (i < 64) {
      observer.watch(value, native.trackObject(value, String(i)), i);
      observer.closing(value, 'end');
    }
  }
  meter.phase('followup');
  const journal = observer.snapshot();
  assert.equal(journal.protected, 64);
  const counts = meter.report(), final = native.report();
  assert.equal(final.resources.length, nativeBudget.maxResources);
  assert.equal(counts.warmup.events.addEventListener.kept, nativeBudget.eventQuota('warmup'));
  assert.ok(counts[phase].events['listener-fired'].kept > 0);
  assert.ok(counts[phase].links.map.dropped > 0);
  const detail = Object.fromEntries(['resources','events','objects'].map(k => [k, final[k].length]));
  const summary = projection(counts, detail, journal);
  assert.equal(summary.totals.writes.kept, 64);
  assert.equal(summary.totals.events.kept, 0);
  const assessment = assessOwnership(journal, { save: {}, insert: {} }, [{ ...retired[0], label: 63 }]);
  assert.equal(assessment.outcomes[0].status, 'insufficient-evidence');
  journal.slots.events = 2048;
  assert.throws(() => projection(counts, detail, journal), /budget/);
});

test('retired keys, values, owners and listeners can all clear while the protected journal survives', () => {
  execFileSync(process.execPath, ['--expose-gc', '--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { observationMeter } from './src/observation-meter.mjs';
    import { ownershipObserver } from './src/ownership-observer.mjs';
    const meter = observationMeter(), observer = ownershipObserver(meter);
    meter.phase('return-1');
    const refs = (() => {
      const key = {}, table = new Map(), child = {}, parent = { table }, callback = () => child;
      const bus = { callback }, token = {}, value = { child };
      table.set(key, value);
      observer.write(bus, 'subscribe', 'sub', child, [callback], 0, token);
      observer.write(table, 'set', 'set', parent, [key, value], 0);
      observer.watch(child, 'o1', 1);
      return [key, table, child, parent, callback, bus, token, value].map(v => new WeakRef(v));
    })();
    for (let i = 0; i < 3; i++) {
      await new Promise(resolve => setImmediate(resolve));
      global.gc();
    }
    assert.ok(refs.every(r => r.deref() === undefined));
    const result = observer.snapshot();
    assert.equal(result.rows[0].alive, false);
    assert.equal(result.protected, 2);
  `]);
});
