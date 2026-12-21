import test from 'node:test';
import assert from 'node:assert/strict';
import {combine,evaluate} from '../experiments/holdout-225/score.mjs';
import {budget,ticket,question,here} from '../experiments/holdout-225/lib.mjs';
import {read,digest} from '../toolbox/lib.mjs';
import {join} from 'node:path';

test('every published case uses the frozen rubric and has one record per arm per round',()=>{
  const r=read(join(here,'results.json'));
  assert.equal(r.protocol,digest(join(here,'protocol.md')));
  assert.deepEqual(r.budget,budget);
  assert.equal(r.tool,read(join(here,'../oss-three/results.json')).tool.digest);
  assert.deepEqual(r.studies.map(s=>s.id).sort(),['E1','T1','X1']);
  const answers=new Set(),sessions=[];
  for(const q of r.studies){
    assert.equal(q.controls.key,digest(join(here,'fixtures',q.id,'private/key.json')));
    sessions.push(q.controls.old.sha,q.controls.fixed.sha,...q.groups.map(g=>g.sha));
    for(const x of q.records){
      assert(!answers.has(x.sha));
      answers.add(x.sha);
      assert(x.reads<=budget.reads&&x.bytes<=budget.bytes);
      assert.equal(x.within,x.ms<=budget.seconds*1000);
      if(x.repair.receipt)sessions.push(x.repair.receipt);
      if(x.repair.status==='released'){
        assert(x.repair.peer&&x.repair.reopen==='checked'&&x.repair.retained===0);
      }
      for(const e of Object.values(x.evidence))if(e.sha)sessions.push(e.sha);
      if(x.proof){
        const {trace,check}=x.evidence;
        assert(check?.states?.some(p=>p.slice(0,3).every(s=>s==='identity-match'))||
          trace?.paths?.every(s=>s==='observed-path'));
      }
    }
    const {arms,deltas,gate,delta}=q;
    assert.deepEqual(evaluate(q.records),{arms,deltas,gate,delta});
  }
  const {arms,paired,passed}=r;
  assert.deepEqual(combine(r.studies),{arms,paired,passed});
  assert.equal(answers.size,27);
  assert.equal(sessions.length,r.sessions+r.failures.length);
  assert.equal(new Set(sessions).size,sessions.length);
});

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
