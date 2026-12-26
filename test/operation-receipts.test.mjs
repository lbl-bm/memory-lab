import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {digest,read,root} from '../toolbox/lib.mjs';
import {combine,evaluate} from '../experiments/holdout-225/score.mjs';

const dir=join(root,'experiments/operation-identity');
const get=name=>read(join(dir,name));
const budget=get('budget.json');
test('keep the original Lexical result and the common limits',()=>{
  assert.deepEqual(budget,get('../evidence-next/budget.json'));
  const original=get('../holdout-225/results.json').studies.find(s=>s.id==='E1');
  assert.equal(original.arms.C.verified,0);
  assert.equal(original.arms.C.n,3);
  assert.equal(original.controls.key,get('e1-results.json').studies[0].controls.key);
  const [study]=get('e1-results.json').studies;
  const frozen=get('frozen.json');
  assert.equal(study.version.implementation,frozen.implementation);
  assert.equal(study.version.tool,frozen.tool);
  assert.equal(study.version.dirty,false);
  assert.equal(study.gate,true);
  for(const row of study.records.filter(r=>r.proof)){
    for(const e of [row.evidence.check,row.evidence.trace]){
      assert.deepEqual(e.operation.map(r=>[r.before,r.newInScope,r.after,r.exit]),
        Array(4).fill([0,1,0,'left-scope']));
    }
  }
});

for(const q of ['E1','N1','N2','W0','W1','W2'])test(q+' separates candidate rankings, observed scope, identity replay and patch results',()=>{
  const folder=q.startsWith('W')?join(root,'experiments/ownership'):dir;
  const load=name=>read(join(folder,name));
  const file=suffix=>load(q.toLowerCase()+'-'+suffix+'.json');
  const report=file('results'),review=file('review'),replay=file('audit');
  const [study]=report.studies;
  assert.equal(study.id,q);
  assert.equal(replay.q,q);
  assert.deepEqual(replay.policy,report.policy);
  assert.deepEqual(report.budget,budget);
  assert.equal(report.protocol,digest(join(folder,'protocol.md')));
  assert.equal(review.protocol,report.protocol);
  assert.equal(new Set(review.reviews.map(r=>r.packet)).size,9);
  assert.equal(new Set(study.records.map(r=>r.alias)).size,9);
  for(const g of replay.groups){
    assert.equal(g.verified,g.reasons.length===0);
    for(const {alias,op,sha} of g.sources){
      const observation=study.records.find(r=>r.alias===alias).evidence[op];
      assert.equal(observation.sha,sha);
    }
    for(const side of ['old','fixed']){
      const trace=g[side];
      if(trace.error)continue;
      const same=trace.opened.length===4&&trace.opened.every(Boolean)&&
        trace.peer.length===6&&trace.peer.every(Boolean);
      assert.equal(trace.same,same);
      if(!same)assert(g.reasons.includes(side+'-identity-mismatch'));
    }
  }
  if(q==='W0'){
    const old=get('n1-results.json').studies[0];
    assert.equal(old.arms.C.verified,0);
    assert.equal(study.controls.key,old.controls.key);
    assert.equal(study.version.dirty,false);
    assert.equal(study.gate,true);
    assert.equal(study.version.implementation,load('frozen.json').implementation);
    assert.equal(study.version.tool,load('frozen.json').tool);
  }else if(q!=='E1'){
    assert.deepEqual(study.version,load('frozen.json'));
    assert.equal(report.frozen,study.version.commit);
    assert.equal(study.controls.key,digest(join(folder,'fixtures',q,'private/key.json')));
  }
  for(const row of study.records){
    const vote=review.reviews.find(v=>v.alias===row.alias);
    assert.deepEqual([row.rank,row.peerBlame,row.judged],[vote.rank,vote.peerBlame,vote.level==='exact']);
    assert(row.reads<=budget.reads&&row.bytes<=budget.bytes);
    assert.equal(row.within,row.ms<=budget.seconds*1000);
    if(row.repair.status==='released'){
      assert.equal(row.repair.retained,0);
      assert(row.repair.receipt&&row.repair.peer&&row.repair.reopen==='checked');
    }
    if(!row.proof)continue;
    assert(row.judged&&row.arm==='C');
    const pair=replay.groups.find(g=>g.verified&&g.sources.some(s=>{
      if(s.alias!==row.alias)return false;
      const e=row.evidence[s.op];
      return e.sha===s.sha&&e.status==='observed'&&e.operation.length===4&&
        e.operation.every(x=>x.newInScope===1)&&
        (s.op==='check'?e.states.some(path=>path.slice(0,3).every(x=>x==='identity-match')):
        e.paths.every(x=>x==='observed-path'));
    }));
    assert(pair);
    assert.deepEqual(pair.reasons,[]);
    for(const side of ['old','fixed']){
      const r=pair[side];
      assert.deepEqual(r.opened,Array(4).fill(true));
      assert.deepEqual(r.peer,Array(6).fill(true));
      assert.deepEqual(r.alive,Array(3).fill(side==='old'));
      assert(r.sameBusiness&&r.peerAlive&&r.cleanup&&r.reopen==='checked');
    }
  }
  const {arms,deltas,gate,delta}=study;
  assert.deepEqual(evaluate(study.records),{arms,deltas,gate,delta});
  assert.deepEqual(combine(report.studies),{arms:report.arms,paired:report.paired,passed:report.passed});
});
