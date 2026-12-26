import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {digest,read,root} from '../toolbox/lib.mjs';
import {policy} from '../toolbox/run.mjs';
import {budget} from '../experiments/holdout-225/lib.mjs';
import {combine,evaluate} from '../experiments/holdout-225/score.mjs';

const path=file=>join(root,'experiments/evidence-next',file);
const get=file=>read(path(file));

test('H1 keeps both independent verdicts, rejected edits and real releases separate',()=>{
  const r=get('results.json'),review=get('h1-review.json'),[s]=r.studies;
  assert.equal(r.protocol,digest(path('protocol.md')));
  assert.equal(review.protocol,r.protocol);
  assert.equal(s.id,'H1');
  assert.equal(s.records.length,9);
  assert.equal(new Set(review.reviews.map(x=>x.packet)).size,9);
  for(const t of s.records){
    const v=review.reviews.find(x=>x.alias===t.alias);
    assert.deepEqual([t.rank,t.peerBlame,t.proof],[v.rank,v.peerBlame,v.level==='exact']);
    if(t.proof){
      assert(t.calls.includes('trace')&&t.calls.includes('check')&&!v.overclaim);
      const {trace,check}=t.evidence;
      assert.deepEqual(trace.selection.opened,check.selection.opened);
      assert.deepEqual(trace.selection.peer,check.selection.peer);
      assert.deepEqual(trace.observed.map(x=>x.edges),['1','2','3'].map(index=>
        ['history',index,'_onBufferChange','_listeners','0']));
      const panel=check.selection.paths.findIndex(p=>p.includes('main')&&p.includes('_listeners'));
      assert.deepEqual(check.states[panel],['not-in-path','not-in-path','not-in-path','identity-match']);
      assert.deepEqual(check.states[0],['identity-match','identity-match','identity-match','not-in-path']);
      assert.deepEqual(check.matches[0].positions,[[1,0],[2,0],[3,0],null]);
    }
    if(t.repair.status==='invalid-edit')assert.deepEqual(t.repair,{status:'invalid-edit'});
    else{
      assert.equal(t.repair.status,'released');
      assert.equal(t.repair.retained,0);
      assert(t.repair.peer&&t.repair.reopen==='checked'&&t.repair.receipt);
    }
  }
  const {arms,deltas,gate,delta}=s;
  assert.deepEqual(evaluate(s.records),{arms,deltas,gate,delta});
  assert.deepEqual(combine(r.studies),{arms:r.arms,paired:r.paired,passed:r.passed});
});

test('new browser cohort keeps historical cost limits and frozen case order',()=>{
  assert.deepEqual(get('budget.json'),{...budget,chrome:'159.0.8154.113'});
  const key=get('fixtures/H1/private/key.json');
  for(const id of ['CK-attempt','H1']){
    assert.equal(key.selection,digest(path('fixtures/'+id+'/private/selection.json')));
  }
  assert.deepEqual(key.upstream,get('fixtures/H1/private/selection.json').attemptOrder[1]);
  const ck=get('fixtures/CK-attempt/private/comparison.json');
  assert.deepEqual(ck.reasons,['retention-not-reproduced']);
  assert.equal(ck.before.retained,0);
  assert.equal(ck.after.retained,0);
  assert.equal(key.admission.before.retained,3);
  assert.equal(key.admission.after.retained,0);
  assert.deepEqual(key.admission.reasons,[]);
});

test('independent regrade accounts for the original 27 answers and any differences',()=>{
  const audit=get('recheck.json');
  assert.equal(audit.previous,digest(path('../holdout-225/results.json')));
  assert.equal(audit.protocol,digest(path('protocol.md')));
  const prior=get('../holdout-225/results.json').studies;
  assert.equal(audit.reviews.length,27);
  assert.equal(new Set(audit.reviews.map(r=>r.packet)).size,27);
  for(const s of prior){
    for(const r of s.records){
      const v=audit.reviews.find(x=>x.q===s.id&&x.alias===r.alias);
      assert.equal(v.sameProof,r.proof===(v.level==='exact'));
      assert.equal(v.sameLocation,r.rank===v.rank&&r.peerBlame===v.peerBlame);
      if(r.arm==='A')assert.equal(v.level,'none');
    }
  }
});

test('known lexical selection diagnostic uses distinct runs and excludes warmup',()=>{
  const data=get('lexical-results.json'),vote=get('lexical-vote.json');
  assert.equal(vote.resultsSha256,digest(path('lexical-results.json')));
  assert.equal(data.chrome,get('budget.json').chrome);
  assert.deepEqual(data.policy,policy);
  assert.equal(new Set(data.records.map(x=>x.sha)).size,12);
  assert.equal(data.pairs.length,6);
  for(const p of data.pairs)assert.deepEqual(p.reasons,[]);
  for(const side of ['old','fixed']){
    const rows=data.records.filter(x=>x.side===side);
    assert.equal(rows.length,6);
    for(const x of rows){
      assert.deepEqual(x.alive,Array(3).fill(side==='old'));
      assert(x.peer&&x.reopen==='checked');
      if(!x.diagnostic)continue;
      assert.deepEqual(x.visits.map(v=>v.position),vote.slots[side].positionsPerSession);
      assert(x.visits.every(v=>v.correspondingStrong&&!v.modelIsDom));
      assert.deepEqual(x.checks[0].status.slice(0,3),Array(3).fill(side==='old'?'identity-match':'collected'));
      assert.equal(x.checks[1].status[3],'identity-match');
    }
    const samples=rows.filter(r=>r.diagnostic).flatMap(r=>r.visits.slice(1));
    assert.equal(samples.length,9);
    for(const i of [0,1]){
      for(const [key,prop] of [['hit','same'],['reused','reused']]){
        assert.equal(vote.slots[side][i+3][key],samples.filter(r=>r.slots[i][prop]).length+'/9');
      }
    }
  }
});
