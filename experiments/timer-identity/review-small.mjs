import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hash } from '../../src/config.mjs';
import { assessOwnership,projection } from '../../src/ownership-report.mjs';

const file = new URL('small.json',import.meta.url);
const dir = process.argv[2] ?? JSON.parse(readFileSync(file)).dir;
const bytes = key=>readFileSync(join(dir,key+'.json'));
const off=JSON.parse(bytes('off')), on=JSON.parse(bytes('on'));
const live = r=>r.facts.filter(f=>f.alive).map(f=>f.label);
for (const r of [off,on]) {
  assert.equal(r.chrome,JSON.parse(readFileSync(new URL('../callback-identity/runtime.json',import.meta.url))).chrome);
  assert.deepEqual(r.errors,[]);
  assert.ok(r.sample.forcedGC && r.followup.forcedGC);
  assert.deepEqual(live(r),['interval','loop','queue','peer']);
  const hits=r.countsByTask;
  assert.ok(hits.cancelled===0 && hits.handoff===1 && hits.peer>1 && hits.interval>1 && hits.queue>1 && hits.loop>1);
}
assert.ok(!off.on && on.on);
assert.deepEqual(off.facts.map(f=>f.alive),on.facts.map(f=>f.alive));
assert.deepEqual(projection(on.counts,on.report,on.journal),on.budget);
assert.deepEqual(assessOwnership(on.journal,on.sources,on.facts),on.prediction);
const evidence = on.prediction.top.flatMap(g=>g.instances);
assert.deepEqual(evidence.map(e=>e.label).sort(),['interval','loop','queue']);
const find = id=>on.journal.timers.rows.find(t=>t.ticket===id);
for (const e of evidence) {
  const t=find(e.timer);
  assert.deepEqual(t.registered,t.final);
  assert.equal(t.final.target,e.identity);
  assert.equal(t.state,'active');
  if (e.label==='interval') {
    assert.ok(t.fires>1 && !e.previous);
  } else {
    const prev=find(e.previous);
    assert.equal(prev.state,'completed');
    assert.equal(prev.delivered.target,t.final.target);
    assert.notEqual(prev.handle,t.handle);
    if (e.label==='loop') assert.notEqual(prev.delivered.member,t.final.member);
    if (e.label==='queue') assert.notEqual(prev.delivered.path.at(-2).id,t.final.path.at(-2).id);
  }
}
const warmup=on.counts.warmup.resources.addEventListener;
assert.ok(warmup.dropped>0);
const result={dir,off:hash(bytes('off')),on:hash(bytes('on')),chrome:on.chrome,
  live:live(on),ranked:evidence.map(e=>e.label),hits:{off:off.countsByTask,on:on.countsByTask},
  warmup,used:on.budget.used,retained:on.journal.timers.rows.length};
if (process.argv[2]) writeFileSync(file,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
else assert.deepEqual(result,JSON.parse(readFileSync(file)));
console.log('Verified Chrome timer controls and both requeue forms',dir);
