import test from 'node:test';
import assert from 'node:assert/strict';
import { selector } from '../experiments/agent-blind/materials.mjs';
import { budget,charge,release,ticket } from '../experiments/agent-blind/study.mjs';
import { change } from '../experiments/agent-blind/repair.mjs';
import { score,stable } from '../experiments/agent-blind/score.mjs';

test('frozen anonymous arms share a base cost and pay for extra heap queries',()=>{
  assert.match(budget.tool,/^[a-f\d]{64}$/);
  const r={project:{preparationMs:50},browserMs:6000,heap:{defaultMs:1000,queryMs:2200}};
  assert.deepEqual(budget.arms.map(arm=>charge(r,arm)),[0,7050,9250,9250]);
  assert.throws(()=>ticket('../private/key.json'));
});
test('only direct object lookups and DOM selectors can declare a subject',()=>{
  assert.equal(selector({}),undefined);
  const peer='document.querySelector("#peer")';
  assert.equal(typeof selector({opened:"document.querySelectorAll('div')[1].firstChild",peer}),'function');
  for (const opened of ['window.x;alert(1)','globalThis.__mlSession','window.fn()','document.body.remove()','document["x"]','window.x=2']) {
    assert.throws(()=>selector({opened,peer}));
  }
});
test('release needs each generation ended and an active checked peer',()=>{
  const facts=[{role:'companion',alive:true},...Array.from({length:3},()=>({role:'retired',alive:false,ended:true}))];
  const r={peer:'checked',reopen:'checked',facts};
  assert(release(r,0));
  facts[0].alive=false;
  assert(!release(r,0));
  facts[0].alive=true;
  facts[1].ended=false;
  assert(!release(r,0));
});
test('proposed patches require a unique literal old text and no automatic rewrites',()=>{
  assert.equal(change('aa\nbb',{old:'a\r\nb',new:'$&'}),'a$&b');
  for (const old of ['aa','b','']) assert.throws(()=>change('aaa',{old,new:'x'}));
});
test('one peer blame vetoes stability and paired gains and losses are kept separately',()=>{
  assert.equal(stable([{hit:true},{hit:true},{peerBlame:true}]),false);
  assert.equal(stable([{hit:true},{hit:true},{}]),true);
  const rows=budget.arms.flatMap(arm=>[1,2,3].map(round=>({q:'Q1',round,arm,
    hit:round!==(arm==='B'?1:2),ms:null,rank:3})));
  const result=score(rows);
  assert.deepEqual(result.deltas['C-B'].hit,{gains:1,losses:1});
  assert.equal(result.arms.C.first,0);
  assert.equal(result.arms.C.stable,1);
  assert.throws(()=>score(rows.slice(1)));
});
