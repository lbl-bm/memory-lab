// Reconcile the primary report, manual reading receipts, and the separate
// measurement-boundary repeat. Never use an answer to select graph nodes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { read } from './offline.mjs';
import { digest,appRoot,cases,load } from './receipts.mjs';
import { evidence,route } from './evidence.mjs';
import { compile } from './report.mjs';

const here=import.meta.dirname;
function verify(dir) {
  const r=read(join(dir,'results.json'));
  const output=compile(r.inputs.map(x=>[resolve(x.home),x.ids]));
  for (const [file,bytes] of Object.entries(output)) assert.equal(readFileSync(join(dir,file),'utf8'),bytes,file);
  return r;
}
const primary=verify(here);
const {rows,order}=read(join(here,'readings.json'));
assert.equal(rows.length,16);
for (const id of cases) {
  const group=rows.filter(row=>row.id===id);
  assert.deepEqual(group.map(g=>g.step),order);
  const input=primary.inputs.find(x=>x.ids.includes(id));
  const start=read(join(input.home,'start.json'));
  const source=appRoot(start,id);
  for (const [i,entry] of group.entries()) {
    const {path,sha256,...record}=entry;
    assert.equal(digest(path),sha256);
    assert.deepEqual(read(path),record);
    assert.ok(!i || entry.time>group[i-1].time);
    assert.ok(entry.ranking.length<=3);
    for (const pair of entry.ranking) for (const site of pair.split(' + ')) {
      const [file,n]=site.split(':');
      assert.ok(readFileSync(join(source,file),'utf8').split('\n')[Number(n)-1]?.trim(),site);
    }
  }
}
console.log('Primary',primary.sessions,'sessions,',primary.partial.length,'partial,',rows.length,'reading records');
const diag=read(join(here,'timing.json'));
const rerun=verify(diag.dir);
assert.equal(digest(join(diag.dir,'results.json')),diag.digest);
assert.equal(rerun.sessions,24);
assert.deepEqual(rerun.partial,[]);
assert.deepEqual(rerun.applications,primary.applications);
assert.deepEqual(rerun.runtime,primary.runtime);
assert.equal(rerun.memlab,primary.memlab);
function kept(meter) {
  return Object.values(meter).flatMap(c=>Object.values(c.timerRecords??{})).reduce((n,c)=>n+c.kept,0);
}
function evicted(meter) {
  return Object.values(meter).reduce((n,c)=>n+(c.timerGaps?.['history-evicted']?.dropped??0),0);
}
const rowsAtEnd=rerun.batches.flatMap(b=>read(b.file).cases[0].trials.filter(t=>t.probe).map(t=>{
  assert.equal(t.journal.timers.rows.length,kept(t.counts));
  assert.ok(t.afterReopen.counts.reopen && !t.counts.reopen);
  return [b.label,t.side,t.repeat,t.journal.timers.rows.length,kept(t.counts),kept(t.afterReopen.counts),
    evicted(t.counts),evicted(t.afterReopen.counts)];
}));
assert.equal(rowsAtEnd.length,12);
assert.deepEqual(rowsAtEnd,diag.counters);
console.log('Separate timing check',rerun.sessions,'sessions,',rowsAtEnd.length,'same-turn projections');

// Audit the published totals after extraction. A one-step property edge
// needs an independently valid path to its source in the same snapshot.
const sessions=r=>r.inputs.flatMap(x=>load(x.home,x.ids));
const main=sessions(primary);
const both=main.concat(sessions(rerun));
for (const field of ['profile','isolate']) {
  assert.equal(new Set(both.map(r=>r.meta[field])).size,both.length);
}
for (const arm of ['B','D']) {
  const totals={endpoint:0,onPath:0,direct:0,viaProperty:0,nativeJoin:arm==='D'?0:null};
  for (const r of main.filter(x=>x.arm===arm && x.side==='old')) {
    const {slots}=evidence(r);
    for (const [i,subject] of slots.entries()) {
      if (!subject.primary) continue;
      const slot=r.q.slots[i];
      totals.endpoint+=Number(subject.endpoint);
      totals.onPath+=Number(subject.appears);
      if (arm==='D') totals.nativeJoin+=Number(subject.joins.length>0);
      if (subject.usable) totals.direct++;
      else if (slot.incoming.some(e=>e.type==='property' && r.q.slots.some(other=>
        other.id===e.id && route(other) && !other.path.some(p=>p.id===slot.id)))) totals.viaProperty++;
    }
  }
  assert.deepEqual(totals,{endpoint:0,onPath:3,direct:27,viaProperty:9,nativeJoin:arm==='D'?9:null});
  console.log(arm,'old targets',totals);
}
