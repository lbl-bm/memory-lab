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

test('missing or inconsistent evidence for either callback, the delivery or the owner must abstain', () => {
  const { Task,declare,fire,finish }=setup();
  const job = new Task();
  declare(job,'retired');
  job.poll();
  job.close();
  fire(job.queue.handle);
  const result = finish();
  assert.equal(result.top.length,1);
  for (const change of [
    (a,b) => { delete b.final; },
    (a,b) => { b.registered.member='other'; },
    (a,b) => { b.final.wrapper='other'; },
    (a,b) => { b.final.path[0].id='other'; },
    (a,b) => { b.final.path.at(-2).id='other'; },
    (a,b) => { b.final.target='other'; },
    (a,b) => { b.final.objectId='other'; },
    (a,b) => { b.final.generation='return-2'; },
    (a,b) => { b.parent=null; },
    (a,b) => { b.queuedAt=a.firedAt; },
    (a,b) => { b.endedAt=b.queuedAt; },
    (a,b) => { b.firedAt=b.queuedAt; },
    (a,b,s) => { delete s[b.site].line; },
    a => { a.state='active'; },
    a => { delete a.endedAt; },
    a => { delete a.delivered; },
    a => { a.delivered.member='other'; },
    (a,b,s) => { delete s[b.site]; },
    (a,b,s) => { delete s[b.final.path[0].capture]; },
    (a,b,s) => { delete s[b.final.path.at(-1).capture]; },
    (a,b,s,j) => { j.timers.rows.shift(); },
  ]) {
    const {journal,sources,facts}=structuredClone(result);
    change(...journal.timers.rows,sources,journal);
    const p=assessOwnership(journal,sources,facts);
    assert.equal(p.outcomes[0].status,'insufficient-evidence',change.toString());
    assert.deepEqual(p.top,[],change.toString());
  }
});

test('capacity loss, evicted history and a kept but unlinked registration have separate counters', () => {
  const { Task,realm,declare,fire,finish }=setup();
  const job=new Task();
  declare(job,'retired');
  job.schedule();
  for (let i=0;i<100;i++) fire(job.handle);
  for (let i=0;i<32;i++) new Task().interval();
  for (let i=0;i<200;i++) new realm.EventTarget().addEventListener('busy',()=>{});
  job.close();
  const r=finish(), c=r.counts['return-1'];
  assert.equal(r.journal.timers.rows.length,64);
  assert.equal(c.timerGaps.capacity.dropped,1);
  assert.equal(c.timerGaps['history-evicted'].dropped,68);
  assert.equal(r.counts.followup.timerGaps['no-declared-path'].dropped,31);
  assert.equal(r.budget.totals.timerRecords.kept,64);
  assert.equal(r.budget.used.resources,144);
  assert.equal(r.top[0].instances[0].label,'retired');
});

test('direct enrollment after scheduling and simple named callbacks keep the original closure', () => {
  const src=code.replace('const view = { channel: { subject: this } };','const target = this;')
    .replace('this.handle = globalThis.setInterval(() => { view.channel.subject.hits++; }, 10);',
      'function repeat() { target.hits++; } this.handle = globalThis.setInterval(repeat, 10);');
  const { Task,declare,fire,finish }=setup(src);
  const job=new Task();
  job.interval();
  declare(job,'late');
  job.close();
  fire(job.handle);
  const r=finish();
  assert.equal(job.hits,1);
  assert.equal(r.top.length,1);
  assert.equal(r.sources[r.top[0].holdingSite].op,'setInterval');
});

test('no synthetic call for defaults, asynchronous callbacks or a nested guard', () => {
  for (const fn of ['(x = this.hits++) => this.hits++','async () => this.hits++',
    'function() { "use strict"; view.channel.subject.hits++; }',
    '() => { const deferred = () => this.hits++; deferred(); }']) {
    const {Task,declare,finish}=setup(code.replace('() => { view.channel.subject.hits++; }',fn));
    const job=new Task();
    declare(job,'old');
    job.interval();
    assert.deepEqual(finish().top,[]);
    assert.equal(job.hits,0);
  }
});

test('one failed dispatch cannot be erased by a later successful interval', () => {
  const { Task,declare,fire,finish }=setup(code.replace('const view =','const view = this.view ='));
  const job=new Task(), next=new Task();
  declare(job,'old');
  declare(next,'live','companion');
  job.interval();
  job.close();
  job.view.channel.subject=next;
  fire(job.handle);
  job.view.channel.subject=job;
  fire(job.handle);
  const r=finish();
  assert.equal(next.hits,1);
  assert.equal(job.hits,1);
  assert.deepEqual(r.top,[]);
  assert.equal(r.journal.timers.rows[0].gap,'unverified-delivery');
});

test('an evicted parent makes the remaining child ungradable, even with both target reads', () => {
  const { Task,declare,fire,finish,realm }=setup();
  const job=new Task();
  declare(job,'old');
  job.schedule();
  job.close();
  fire(job.handle);
  for (let i=0;i<32;i++) {
    const other=new Task();
    other.interval();
    realm.clearTimeout(String(other.handle));
  }
  const r=finish(), child=r.journal.timers.rows.find(t=>t.state==='active');
  assert.deepEqual(child.registered,child.final);
  assert.equal(child.gap,'missing-predecessor');
  assert.equal(r.counts.followup.timerGaps['missing-predecessor'].dropped,1);
  assert.deepEqual(r.top,[]);
});
