import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,select} from '../experiments/rivals/select.mjs';

function pilot(q,located,repairs){
  return {q,records:repairs.map((status,i)=>({round:i+1,within:true,repair:{status},
    outcome:{hit:i<located,solved:status==='released'}}))};
}
const all=['released','released','released'];
test('real repair disagreement qualifies even with unanimous localization',()=>{
  const a=pilot('R1',3,['retained','released','retained']);
  const b=pilot('R2',3,['run-failed','released','run-failed']);
  const c=pilot('R3',3,all);
  assert.deepEqual(classify(a),{id:'R1',located:3,repaired:1,solved:1,valid:true,split:true});
  assert.deepEqual(select([a,b,c]),['R1']);
  assert.equal(classify(b).valid,false);
  assert.equal(classify(c).split,false);
});
test('selection preserves earlier batches then prioritizes partial end-to-end success',()=>{
  const cases=[pilot('R1',1,['abstained','abstained','abstained']),pilot('R4',1,all),
    pilot('R2',3,['released','retained','released']),pilot('R3',0,['abstained','abstained','abstained'])];
  assert.deepEqual(select(cases),['R2','R1']);
  cases[0].records[0].within=false;
  assert.deepEqual(select(cases),['R2','R4']);
  assert.throws(()=>select([...cases,cases[1]]));
});
