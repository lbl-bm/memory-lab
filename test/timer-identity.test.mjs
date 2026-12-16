import test from 'node:test';
import assert from 'node:assert/strict';
import { observationMeter } from '../src/observation-meter.mjs';
import { ownershipObserver, nativeBudget } from '../src/ownership-observer.mjs';
import { installResourceObserver } from '../src/resource-observer.mjs';
import { assessOwnership, projection } from '../src/ownership-report.mjs';
import { markWrites, writePlugin, verifyWrites } from '../src/write-sites.mjs';

const code = `function bindJob(run, owner) {
  const values = [owner];
  return function() { return run.apply(null, values); };
}
class Queue {
  constructor() { this.work = bindJob(this.deliver, this); }
  deliver(self) { self.job(); }
  set(delay, callback) {
    this.job = callback;
    this.handle = globalThis.setTimeout(this.work, delay);
  }
}
class Task {
  hits = 0;
  queue = new Queue();
  interval() {
    const view = { channel: { subject: this } };
    this.handle = globalThis.setInterval(() => { view.channel.subject.hits++; }, 10);
  }
  schedule() {
    this.handle = globalThis.setTimeout(() => {
      this.hits++;
      const next = this.successor || this;
      next.schedule();
    }, 10);
  }
  poll() {
    this.queue.set(10, () => {
      this.hits++;
      this.poll();
    });
  }
  close() {}
}`;

// Deterministic delivery lets the test reuse a handle or replace a queued callback.
function setup(source = code) {
  const tasks = new Map(), meter = observationMeter();
  let next = 0;
  const schedule = repeat => (fn, delay, ...args) => {
    tasks.set(++next,{fn, repeat, args});
    return next;
  };
  const clear = id => { tasks.delete(id); };
  const realm = { EventTarget: class extends EventTarget {}, AbortSignal,
    setTimeout: schedule(false), setInterval: schedule(true), clearInterval:clear, clearTimeout:clear };
  const writes = realm.__mlWrites = ownershipObserver(meter);
  const native = installResourceObserver({ realm, registry:{sites:[]}, epochId:'local', meter, ...nativeBudget });
  const build = { initialOptions:{}, onLoad() {} };
  writePlugin('.',[]).setup(build);
  const instrumented = markWrites(source,'queue.js');
  const bundle = build.initialOptions.banner.js + '\n' + instrumented.code;
  const Task = new Function('globalThis', bundle + '\nreturn Task;')(realm);
  const facts = [];
  function declare(obj, label, role = 'retired') {
    const objectId = native.trackObject(obj,label);
    assert.ok(writes.watch(obj,objectId,label));
    facts.push({label, objectId, phase:meter.current, role, alive:true, ended:role === 'retired'});
  }
  function fire(id) {
    const t = tasks.get(id);
    assert.ok(t);
    if (!t.repeat) tasks.delete(id);
    return Reflect.apply(t.fn,realm,t.args);
  }
  function finish() {
    meter.phase('followup');
    const journal = writes.snapshot();
    const sources = verifyWrites(journal,instrumented.sites,bundle,()=>source);
    const n=native.report(), counts=meter.report();
    const report = {resources:n.resources.length,events:n.events.length,objects:n.objects.length};
    const budget = projection(counts,report,journal);
    return {journal,sources,facts,counts,budget,...assessOwnership(journal,sources,facts)};
  }
  meter.phase('return-1');
  return {realm,meter,Task,declare,fire,finish,reuse(id){ next=id-1; }};
}

test('a live interval must still own the exact callback and a data path to the closed subject', () => {
  const { Task,declare,finish,fire }=setup();
  const task = new Task();
  declare(task,'old');
  task.interval();
  task.close();
  fire(task.handle);
  const result=finish();
  assert.equal(result.top.length,1);
  const [timer] = result.journal.timers.rows;
  assert.equal(timer.op,'setInterval');
  assert.equal(timer.state,'active');
  assert.equal(timer.fires,1);
  assert.deepEqual(timer.registered,timer.final);
  assert.equal(result.sources[timer.site].op,'setInterval');
  assert.equal(timer.final.target,result.journal.rows[0].identity);
  assert.equal(task.hits,1);
});

test('requeue requires completed delivery and the same target, even if the handle and closure change', () => {
  const { Task,meter,declare,fire,finish }=setup();
  const task=new Task();
  declare(task,'old');
  task.schedule();
  task.close();
  const old=task.handle;
  meter.phase('return-2');
  fire(old);
  const result=finish();
  assert.equal(result.top.length,1);
  const [a,b]=result.journal.timers.rows;
  assert.notEqual(old,task.handle);
  assert.notEqual(a.registered.member,b.registered.member);
  assert.equal(a.registered.target,b.registered.target);
  assert.equal(a.state,'completed');
  assert.equal(b.parent,a.ticket);
  assert.equal(b.state,'active');
  assert.equal(result.top[0].instances[0].previous,a.ticket);
});

test('a scheduler can reuse its delivery function while the queued business closure changes', () => {
  const { Task,declare,fire,finish }=setup();
  const task=new Task();
  declare(task,'old');
  task.poll();
  task.close();
  fire(task.queue.handle);
  const result=finish();
  assert.equal(result.top.length,1);
  const [a,b]=result.journal.timers.rows;
  assert.equal(a.registered.member,b.registered.member);
  assert.notEqual(a.registered.path.at(-2).id,b.registered.path.at(-2).id);
  assert.equal(result.sources[result.top[0].site].access,'this.queue.set');
  assert.equal(result.sources[result.top[0].holdingSite].op,'setTimeout');
  assert.equal(task.hits,1);
});

test('an active peer taking over the same source and handle never inherits the retired identity', () => {
  const { Task,declare,fire,reuse,finish }=setup();
  const task=new Task(), peer=new Task();
  declare(task,'old');
  declare(peer,'peer','companion');
  task.successor=peer;
  task.schedule();
  task.close();
  reuse(task.handle);
  fire(task.handle);
  assert.equal(peer.handle,task.handle);
  const result=finish();
  assert.deepEqual(result.top,[]);
  const [a,b]=result.journal.timers.rows;
  assert.equal(a.site,b.site);
  assert.notEqual(a.registered.target,b.registered.target);
  assert.equal(b.state,'active');
  assert.equal(result.outcomes[1].status,'excluded-companion');
});

test('cancellation and replacement of the queued job are not remaining timer edges', () => {
  for(const op of ['cancel','replace']) {
    const { Task,realm,declare,finish }=setup();
    const task=new Task();
    declare(task,'old');
    task.poll();
    task.close();
    if(op==='cancel') realm.clearTimeout(task.queue.handle);
    else task.queue.job=()=>{};
    const result=finish();
    assert.deepEqual(result.top,[]);
    assert.equal(result.outcomes[0].status,'insufficient-evidence');
  }
});
