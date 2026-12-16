import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { observationMeter } from '../src/observation-meter.mjs';
import { ownershipObserver } from '../src/ownership-observer.mjs';
import { assessOwnership } from '../src/ownership-report.mjs';
import { markWrites, verifyWrites, writePlugin } from '../src/write-sites.mjs';

const source = `class Channel {
  #items = new Set();
  subscribe(handler) {
    this.#items.add(handler);
    return () => this.#items.delete(handler);
  }
  replace() { const old = this.#items; this.#items = new Set(); return old; }
  first() { return [...this.#items][0]; }
  fire() { for (const fn of this.#items) fn('event'); }
}
class Panel {
  events = [];
  connect(bus) {
    this.detach = bus.subscribe(value => this.events.push(value));
  }
  destroy() {}
}`;
const phase = 'return-1';
function fixture(text = source, model) {
  const meter = observationMeter(), observer = ownershipObserver(meter);
  meter.phase(phase);
  const build = { initialOptions: {}, onLoad() {} };
  writePlugin('.', []).setup(build);
  const { code, sites } = markWrites(text, 'panels.js');
  const bundle = build.initialOptions.banner.js + '\n' + code;
  const realm = { __mlWrites: observer };
  const [Channel, Panel] = new Function('globalThis', bundle + ';return [Channel, Panel]')(realm);
  const bus = new Channel(), panel = new Panel();
  if (model) {
    panel.model = model;
    observer.watch(model, 'o2', 'model');
  }
  panel.connect(bus);
  const original = bus.first();
  observer.watch(panel, 'o1', 'a');
  const facts = [{ label: 'a', objectId: 'o1', role: 'retired', phase, ended: true, alive: true }];
  if (model) facts.push({ ...facts[0], label: 'model', objectId: 'o2' });
  function finish() {
    panel.destroy();
    meter.phase('followup');
    const journal = observer.snapshot();
    const sources = verifyWrites(journal, sites, bundle, () => text);
    return { sources, journal, facts, ...assessOwnership(journal, sources, facts) };
  }
  return { finish, panel, bus, Panel, original, realm, meter };
}

test('rechecks the exact registered function, private Set and captured receiver without firing the business handler', () => {
  const { bus, original, panel, finish } = fixture();
  assert.equal(bus.first(), original);
  assert.deepEqual(panel.events, []);
  bus.fire();
  const r = finish();
  assert.deepEqual(panel.events, ['event']);
  assert.equal(r.top.length, 1);
  const [candidate] = r.top, [row] = r.journal.rows, [link] = row.links;
  assert.equal(r.sources[candidate.site].access, 'bus.subscribe');
  assert.equal(r.sources[candidate.holdingSite].access, 'this.#items.add');
  assert.equal(link.ids.value, link.storage.ids.value);
  assert.equal(link.ids.owner, link.storage.ids.parent);
  assert.equal(link.proof.final.receiver, row.identity);
  assert.equal(link.proof.final.member, link.ids.value);
  assert.equal(link.proof.final.container, link.storage.ids.owner);
  assert.equal(link.after, 'present');
  bus.fire();
  assert.deepEqual(panel.events, ['event','event']);
});

test('changed callback from the same site, detached container, and a mere registration are all insufficient', () => {
  for (const action of ['replace', 'detach', 'swap']) {
    const { bus, panel, Panel, finish, original } = fixture();
    let previous;
    if (action === 'swap') previous = bus.replace();
    else panel.detach();
    if (action !== 'detach') new Panel().connect(bus);
    assert.notEqual(bus.first(), original);
    const r = finish();
    if (previous) assert.ok(previous.has(original));
    assert.deepEqual(r.top, []);
    assert.equal(r.outcomes[0].status, 'insufficient-evidence');
  }
});

test('no credit on a mismatched link, lifecycle generation, callback, container, binding or source', () => {
  const r = fixture().finish();
  assert.equal(r.top.length, 1);
  for (const alter of [
    (l, r, f) => { f[0].objectId = 'other'; },
    l => { l.phase = 'return-2'; },
    l => { l.storage.ids.value = 'different'; },
    l => { l.storage.ids.parent = 'different'; },
    l => { l.proof.final.member = 'different'; },
    l => { l.proof.watch.receiver = 'different'; },
    l => { l.proof.final.receiver = 'different'; },
    l => { l.proof.final.container = 'different'; },
    l => { l.proof.final.path = ['other']; },
    l => { l.proof.watch.site = 'different'; },
    l => { delete l.proof.final; },
    l => { delete l.ids; },
    l => { delete l.proof; },
    l => { delete l.storage; },
    (l, r, f, s) => { delete s[l.storage.site]; },
    (l, r, f, s) => { delete s[l.site]; },
    (l, r, f) => { f[0].ended = false; },
  ]) {
    const { journal, sources, facts } = structuredClone(r);
    const [row] = journal.rows;
    alter(row.links[0], row, facts, sources);
    const response = assessOwnership(journal, sources, facts);
    assert.equal(response.outcomes[0].status, 'insufficient-evidence', alter.toString());
    assert.equal(response.top.length, 0, alter.toString());
  }
});

test('a receiver must still point to the same declared object across a close', () => {
  const r = fixture(source, {}).finish();
  const [model, panel] = r.journal.rows;
  const { watch, final } = panel.links[0].proof;
  assert.deepEqual(final.related, { field: 'model', identity: model.identity, objectId: 'o2' });
  assert.deepEqual(final.related, watch.related);
  assert.equal(r.journal.relations, 2);
  assert.equal(r.top.length, 1);
  for (const alter of [
    (p, f) => { f[1].objectId = 'different'; },
    p => { p.final.related.identity = 'different'; },
    p => { delete p.watch.related; },
    p => { delete p.final.related; },
  ]) {
    const { journal, facts } = structuredClone(r);
    alter(journal.rows[1].links[0].proof, facts);
    const result = assessOwnership(journal, r.sources, facts);
    assert.equal(result.top.length, 0);
    assert.equal(result.outcomes[0].status, 'insufficient-evidence');
  }
  const changed = fixture(source, {});
  changed.panel.model = {};
  assert.deepEqual(changed.finish().top, []);
});

test('unsafe callback parameters and async functions never enter a synthetic call', () => {
  for (const arrow of ['(value = this.events.push(1)) => this.events.push(value)',
    '({ value }) => this.events.push(value)', 'async value => this.events.push(value)']) {
    const { panel, finish } = fixture(source.replace('value => this.events.push(value)', arrow));
    assert.equal(finish().top.length, 0);
    assert.deepEqual(panel.events, []);
  }
});

test('a private Map must still contain the same key and exact registered function', () => {
  const text = source.replace('new Set()', 'new Map()')
    .replace('add(handler)', "set('slot', handler)").replace('delete(handler)', "delete('slot')")
    .replace('[...this.#items]', '[...this.#items.values()]');
  const { finish, panel } = fixture(text);
  const r = finish();
  assert.equal(r.sources[r.top[0].holdingSite].access, 'this.#items.set');
  assert.deepEqual(panel.events, []);
  const changed = fixture(text);
  new changed.Panel().connect(changed.bus);
  assert.equal(changed.finish().top.length, 0);
});

test('a second matching store in the same registration makes the evidence ambiguous', () => {
  const text = source.replace('#items = new Set();', '#items = new Set(); other = new Set();')
    .replace('this.#items.add(handler);', 'this.#items.add(handler); this.other.add(handler);');
  const r = fixture(text).finish();
  assert.equal(r.top.length, 0);
  assert.equal(r.outcomes[0].status, 'insufficient-evidence');
});

test('an evicted storage write cannot be replaced by the registration or a public alias', () => {
  const text = source.replace('return () => this.#items.delete(handler);', `
    this.alias = handler;
    const other = new Set();
    for (let i = 0; i < 50; i++) other.add({});
    return () => this.#items.delete(handler);
  `);
  const { meter, finish } = fixture(text);
  const result = finish();
  assert.ok(meter.report()[phase].writes.set.dropped > 0);
  assert.equal(meter.report()[phase].unverified.subscription.dropped, 1);
  assert.equal(result.outcomes[0].status, 'insufficient-evidence');
  assert.deepEqual(result.top, []);
});

test('a live private store does not let the probe keep an unregistered function or target alive', () => {
  execFileSync(process.execPath, ['--expose-gc', '--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { ownershipObserver } from './src/ownership-observer.mjs';
    import { observationMeter } from './src/observation-meter.mjs';
    import { markWrites, writePlugin } from './src/write-sites.mjs';
    const build = { initialOptions: {}, onLoad() {} };
    writePlugin('.', []).setup(build);
    const meter = observationMeter(), observer = ownershipObserver(meter);
    const { code } = markWrites(${JSON.stringify(source)}, 'example.js');
    const [Channel, Panel] = new Function('globalThis', build.initialOptions.banner.js + code +
       ';return [Channel, Panel]')({__mlWrites:observer});
    const bus = new Channel();
    const refs = (() => {
      const target = new Panel();
      target.connect(bus);
      observer.watch(target,'o1','retired');
      const refs = [new WeakRef(target), new WeakRef(bus.first())];
      target.detach();
      target.destroy();
      return refs;
    })();
    for (let i = 0; i < 4; i++) {
      await new Promise(resolve => setImmediate(resolve));
      global.gc();
    }
    assert.equal(bus.first(), undefined);
    assert.ok(refs.every(ref => !ref.deref()));
    const record = observer.snapshot();
    assert.equal(record.protected, 2);
    assert.equal(record.rows[0].links[0].after, 'member-collected');
  `]);
});
