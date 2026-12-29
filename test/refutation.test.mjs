import test from 'node:test';
import assert from 'node:assert/strict';
import {charge,toolsFor} from '../experiments/ablation/record.mjs';
import {combine,difficulty,metrics,summarize} from '../experiments/refutation/score.mjs';

test('prepayment is charged for the first dependent page onward, including catalog-only access',()=>{
  const m={arm:'C',prepay:7201};
  const rows=[{op:'lock'},{op:'trace'}];
  assert.equal(charge(m,rows),7201);
  assert.equal(charge(m,rows,true),0);
  assert.equal(charge(m,rows,true,'check'),0);
  for(const op of ['mem','services']){
    assert.equal(charge(m,rows,true,op),7201);
    assert.equal(charge(m,[...rows,{op}],true,'submit'),7201);
  }
  assert.equal(charge({...m,arm:'B'},[],true),7201);
  assert(!toolsFor('C').includes('check'));
  assert.deepEqual(toolsFor('C',true),['mem','services','trace','check']);
});

const make=(hit,solved=hit)=>({patch:'patch',outcome:{hit,first:hit,solved},repair:{buildMs:2,ms:5},ms:100,toolMs:10});
test('a repair alone or a diagnosis alone does not solve a ticket, failures count in cost',()=>{
  const r=metrics([{...make(true),before:make(false)},{...make(true,false),before:make(true)},
    {...make(false,true),before:make(false)}]);
  assert.deepEqual(r.resolved,{before:1,after:1,wrong:2,gain:1,loss:1});
  assert.equal(r.repair.after,2);
  assert.equal(r.diagnosis.after,2);
  assert.equal(r.failedMs,214);
  assert.equal(r.msPerSuccess,321);
});
function study(id,negative=false,count=1){
  const records=['A','B','C'].flatMap(arm=>[1,2,3].map(round=>({
    arm,round,...make(arm==='C'||round<3),before:make(false)})));
  return {id,pilot:{difficulty:difficulty(count)},records,...summarize(records,negative)};
}
test('a single task, ceiling cases, missing safety controls and mistaken edits cannot meet the project goal',()=>{
  const p=study('P1'),q=study('P2'),n=study('P3',true);
  assert(!combine([p,q]).moreSolved);
  assert(!combine([p,n]).moreSolved);
  assert(!combine([p,study('P2',false,3),n]).moreSolved);
  assert(combine([p,q,n]).moreSolved);
  n.arms.C.misEdits++;
  assert(!combine([p,q,n]).moreSolved);
});
