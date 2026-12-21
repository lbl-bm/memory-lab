import test from 'node:test';
import assert from 'node:assert/strict';
import {combine,evaluate} from '../experiments/holdout-225/score.mjs';
import {budget,ticket,question,here} from '../experiments/holdout-225/lib.mjs';
import {read} from '../toolbox/lib.mjs';
import {join} from 'node:path';

function study(id,n){
  const records=budget.arms.flatMap((arm,i)=>[1,2,3].map(round=>{
    const right=round<=(i===2?n:1);
    return {round,arm,within:true,ms:200+i*20,proof:arm==='C'&&right,rank:right?2:null,
      peerBlame:false,repair:{status:right?'released':'retained'}};
  }));
  return {id,records,...evaluate(records)};
}

test('report counts wins by application separately from net successes',()=>{
  const a=study('q1',3),b=study('q2',1),c=study('q3',0);
  const r=combine([a,b,c]);
  assert.deepEqual(r.passed,['q1']);
  assert.deepEqual(r.paired['C-B'].top3,{gain:1,win:1,tie:1,loss:1});
  assert.equal(r.paired['C-A'].medianPairedMs,40);
  assert.equal(r.arms.C.complete,0);
  assert.equal(r.arms.C.medianEndToEndMs,null);
  assert.throws(()=>combine([a,a]));
});

test('no verification credit from late answers, a patch alone or a hit without identity evidence',()=>{
  const {records}=study('q1',3);
  records[6].proof=false;
  records[7].within=false;
  records[8].rank=null;
  const r=evaluate(records);
  assert.equal(r.arms.C.top3,1);
  assert.equal(r.arms.C.verified,0);
  assert.equal(r.arms.C.repairs,2);
  assert.equal(r.gate,false);
});

test('same study limits, distinct directories and no arbitrary ticket paths',()=>{
  assert.deepEqual(budget,read(join(here,'../oss-three/budget.json')));
  assert.notEqual(question('T1'),question('E1'));
  assert.throws(()=>ticket('../abc'));
  assert.throws(()=>question('../X1'));
});
