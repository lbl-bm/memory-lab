import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {read,digest,root} from '../toolbox/lib.mjs';
import {combine,evaluate} from '../experiments/holdout-225/score.mjs';
import {verifiedSource} from '../experiments/joint/binding.mjs';

const here=join(root,'experiments/joint');
const get=f=>read(join(here,f));
const budget=get('budget.json');
const frozen=get('frozen.json');

test('all previously rejected checks get individual outcomes without a score',()=>{
  const {scored,rows}=get('prior-paths.json');
  assert.equal(scored,false);
  const cases=[];
  for(const i of [1,2]){
    const f='../ownership/w'+i+'-results.json';
    for(const r of get(f).studies[0].records){
      const c=r.evidence.check;
      if(c?.status!=='unavailable')continue;
      const id='W'+i+'-'+r.round;
      const row=rows.find(x=>x.id===id);
      cases.push(id);
      assert.equal(row.original,digest(join(here,f)));
      assert.equal(row.checks.length,c.selection.paths.length);
      assert(row.checks.some(s=>!s.problem));
      assert(row.checks.every(s=>s.visits<=4096&&s.states.length===4));
      assert(row.checks.reduce((sum,s)=>sum+s.visits,0)<=10000);
    }
  }
  assert.deepEqual(rows.map(r=>r.id),cases);
});

test('same budget, historical scores and identical control applications',()=>{
  assert.deepEqual(budget,get('../ownership/budget.json'));
  for(const i of [1,2]){
    const prior=get('../ownership/w'+i+'-results.json').studies[0];
    const current=get('r'+i+'-results.json').studies[0];
    assert.equal(prior.arms.C.verified,i===1?1:3);
    assert.equal(prior.controls.key,current.controls.key);
    for(const side of ['old','fixed'])assert.equal(prior.controls[side].script,current.controls[side].script);
    assert(current.gate);
  }
});

const unsuccessful=get('unsuccessful-repairs.json');
for(const id of ['R1','R2','J1','J2'])test(id+' grades require a single verified identity and an actual repair receipt',()=>{
  const prefix=id.toLowerCase();
  const report=get(prefix+'-results.json'),replay=get(prefix+'-audit.json'),review=get(prefix+'-review.json');
  const [study]=report.studies;
  assert.equal(study.id,id);
  if(id.startsWith('R'))assert.equal(study.version.dirty,false);
  else{
    assert.deepEqual(study.version,frozen);
    assert.equal(report.frozen,frozen.commit);
    const fixture='fixtures/'+id+'/private/';
    assert.equal(study.controls.key,digest(join(here,fixture,'key.json')));
    const key=get(fixture+'key.json');
    assert.equal(key.selection,digest(join(here,fixture,'selection.json')));
    for(const side of ['old','fixed'])assert.equal(study.controls[side].sha,key.admission.receipts[side].sha256);
  }
  assert.equal(report.protocol,digest(join(here,'protocol.md')));
  assert.equal(report.protocol,review.protocol);
  assert.deepEqual(report.budget,budget);
  assert.equal(study.version.tool,frozen.tool);
  assert.equal(study.version.implementation,frozen.implementation);
  for(const row of study.records){
    assert.equal(row.within,row.ms<=budget.seconds*1000);
    assert(row.bytes<=budget.bytes&&row.reads<=budget.reads);
    const vote=review.reviews.find(r=>r.alias===row.alias);
    assert.deepEqual([row.rank,row.peerBlame,row.judged],[vote.rank,vote.peerBlame,vote.level==='exact']);
    if(row.judged){
      assert.equal(row.arm,'C');
      assert.deepEqual(row.basis,{op:vote.op,member:vote.member});
    }
    assert.equal(row.proof,row.judged&&verifiedSource(row.alias,row.basis,row.evidence,replay));
    const rejected=unsuccessful.find(s=>s.id===id&&s.alias===row.alias);
    if(row.repair.status==='released'){
      assert(!rejected);
      assert.equal(row.repair.retained,0);
      assert(row.repair.receipt&&row.repair.peer&&row.repair.reopen==='checked');
    }else assert.equal(rejected.status,row.repair.status);
  }
  const {arms,deltas,gate,delta}=study;
  assert.deepEqual(evaluate(study.records),{arms,deltas,gate,delta});
  assert.deepEqual(combine(report.studies),{arms:report.arms,paired:report.paired,passed:report.passed});
});
