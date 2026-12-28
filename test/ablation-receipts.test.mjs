import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {root,read,digest} from '../toolbox/lib.mjs';
import {verifiedSource} from '../experiments/joint/binding.mjs';
import {grade,summarize,combine,verifiedCollection} from '../experiments/ablation/score.mjs';
import {toolsFor} from '../experiments/ablation/record.mjs';

const here=join(root,'experiments/ablation');
const get=name=>read(join(here,name));
const frozen=get('frozen.json'),budget=get('budget.json');
test('the five arms pin the previous tool and keep a single shared budget',()=>{
  assert.equal(frozen.tool,get('../joint/frozen.json').tool);
  assert.deepEqual(budget,{...get('../joint/budget.json'),arms:['A','B','C','D','E']});
  for(const f of ['src','toolbox','tools/ownership.mjs','experiments/joint/observe.mjs',
    'experiments/operation-identity/observe.mjs','experiments/holdout-225/run.mjs','experiments/holder-v2/paths.mjs']){
    assert(frozen.objects[f]);
    assert.equal(frozen.objects[f],get('../joint/frozen.json').objects[f]);
  }
});

for(const id of ['K1','K2','K3'])test(id+' keeps paired decisions, independent grading, control direction and actual receipts',()=>{
  const prefix=id.toLowerCase(),report=get(prefix+'-results.json'),replay=get(prefix+'-audit.json'),review=get(prefix+'-review.json');
  const [s]=report.studies;
  assert.equal(s.id,id);
  assert.deepEqual(s.version,frozen);
  assert.deepEqual(report.budget,budget);
  assert.equal(report.frozen,frozen.commit);
  assert.equal(report.protocol,digest(join(here,'protocol.md')));
  assert.equal(review.protocol,report.protocol);
  const base='fixtures/'+id+'/private/',key=get(base+'key.json');
  assert.equal(s.negative,key.negative===true);
  assert.equal(s.controls.key,digest(join(here,base+'key.json')));
  assert.equal(key.selection,digest(join(here,base+'selection.json')));
  for(const side of ['old','fixed'])assert.equal(s.controls[side].sha,key.admission.receipts[side].sha256);
  assert.equal(new Set(s.records.flatMap(r=>[r.alias,r.before.alias])).size,30);
  assert.equal(new Set(s.records.flatMap(r=>[r.sha,r.before.sha])).size,30);
  assert.equal(review.reviews.length,15);
  for(const row of s.records){
    const v=review.reviews.find(item=>item.alias===row.alias);
    assert.deepEqual([row.rank,row.clear,row.peerBlame,row.judged],[v.rank,v.clear,v.peerBlame,v.level==='exact']);
    assert.deepEqual([row.before.rank,row.before.clear,row.before.peerBlame],[v.before.rank,v.before.clear,v.before.peerBlame]);
    assert(row.calls.every(op=>toolsFor(row.arm).includes(op)));
    assert(row.reads<=budget.reads&&row.before.reads<row.reads&&row.bytes<=budget.bytes);
    assert(row.before.submission+row.submission<=budget.submission);
    assert(row.ms>=row.before.ms+row.toolMs);
    for(const r of [row.before,row]){
      assert.equal(r.within,r.ms<=budget.seconds*1000);
      assert.deepEqual(r.outcome,grade(r,s.negative));
      if(r.repair.status==='released'){
        assert(!s.negative&&r.repair.receipt&&r.repair.peer&&r.repair.reopen==='checked');
        assert.equal(r.repair.retained,0);
      }
    }
    const verify=s.negative?verifiedCollection:verifiedSource;
    if(row.judged)assert.deepEqual(row.basis,{op:v.op,member:v.member});
    assert.equal(row.proof,row.judged&&verify(row.alias,row.basis,row.evidence,replay));
  }
  for(const group of replay.groups.filter(g=>g.verified)){
    for(const side of ['old','fixed']){
      const r=group[side];
      assert.deepEqual(r.alive,Array(3).fill(side===(s.negative?'fixed':'old')));
      assert(r.same&&r.sameBusiness&&r.peerAlive&&r.cleanup&&r.reopen==='checked');
    }
  }
  const {arms,paired,negative}=s;
  assert.deepEqual(summarize(s.records,negative),{arms,paired,negative});
  assert.deepEqual(combine([s]).positiveContrasts,report.positiveContrasts);
});
