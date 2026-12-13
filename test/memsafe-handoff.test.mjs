import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unseal } from '../src/experiment/io.mjs';
import { cases, history, local } from '../experiments/memsafe/replay.mjs';
import { validate, assertMatch, paired } from '../experiments/memsafe/handoff.mjs';
import { verify } from '../experiments/memsafe/verify.mjs';

const dir=local('evidence');
const items=cases();
const review=unseal(dir,'review');
const file=i=>readFileSync(join(dir,'packet-'+i+'.json'));

test('same source and same completion yield identical packets across opposite external cleanup outcomes',()=>{
  assert.equal(verify(dir).status,'handoff-only');
  assert.deepEqual(file(0),file(1));
  assert.notDeepEqual(file(0),file(2));
  assert.deepEqual(review.rows.map(r=>r.promoted),[1,1,0,1,0,0,0]);
  assert.equal(review.rows[4].released,1);
  assert.equal(review.engineReruns,0);
  assert.equal(review.investment,null);
});

test('public replay checks raw file receipts, carries only the same packet across plus profiles, and abstains',()=>{
  for(const i of [5,6]){
    const {input,timeline,profiles}=items[i];
    const pairs=profiles.map(profile=>paired({input,timeline,profile},file(i)));
    assertMatch(pairs);
    assert.equal(timeline.heaps.length,5);
    assert.equal(profiles[0].completion,'incomplete');
    assert.deepEqual(pairs,review.rows[i].receipt);
    assert.ok(pairs.every(p=>p.base.sha256===null && p.plus.possible===0 &&
      p.plus.sourceSelection==='abstain' && p.plus.diagnosis===null && p.plus.score===null));
    assert.ok(review.rows[i].sites.some(s=>s.at(-1)==='unresolved-owner'));
    assert.ok(review.rows[i].opaqueImports>0);
    assert.deepEqual(Object.keys(input).sort(),['sources','stage']);
    assert.ok(input.sources.every(s=>!s.path.match(/before|fixed|patch/)));
    assert.deepEqual(Object.keys(profiles[0]).sort(),['completion','endpoints','mode','reportHash']);
  }
});

test('mismatched source, cue, packet, payload and phase are rejected',()=>{
  const {input}=items[5];
  assert.throws(()=>validate(input,JSON.parse(file(6))));
  assert.throws(()=>validate({...input,stage:{...input.stage,task:'timeout'}},JSON.parse(file(5))));
  const packet=JSON.parse(file(5));
  packet.projection.hints[0].status='possible-escape';
  assert.throws(()=>validate(input,packet));
  for(const change of [
    p=>p[1].plus.sha256=review.rows[6].sha256,
    p=>p[0].plus.common='new-stage',
    p=>p[0].plus.profile='new-ranks',
    p=>p[1].base.bytes=1
  ]){
    const pairs=structuredClone(review.rows[5].receipt);
    change(pairs);
    assert.throws(()=>assertMatch(pairs));
  }
  const [archive]=unseal(local('../undo-baseline/evidence'),'predictions');
  for(const change of [p=>p.runs[2].passes[1].bytes--,p=>p.runs[3].consumed[4].phase='back']){
    const a=structuredClone(archive);
    change(a);
    assert.throws(()=>history(a));
  }
});
