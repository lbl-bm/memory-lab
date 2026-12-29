// Read-only reconstruction from the published small receipts. No browsers or locator workspaces.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {read,digest} from '../../toolbox/lib.mjs';
import {grade,verifiedCollection} from '../ablation/score.mjs';
import {toolsFor,charge} from '../ablation/record.mjs';
import {verifiedSource} from '../joint/binding.mjs';
import {summarize,combine,difficulty} from './score.mjs';
import {median} from '../agent-blind/score.mjs';

const at=(...parts)=>join(import.meta.dirname,...parts);
const frozen=read(at('frozen.json'));
export function verify(q,limit=false,base=import.meta.dirname,{protocol=at('protocol.md'),armFor=a=>a}={}){
  const item=(...parts)=>join(base,limit?'limits':'',...parts);
  const report=read(item(q.toLowerCase()+'-results.json'));
  const replay=read(item(q.toLowerCase()+'-audit.json'));
  const review=read(item(q.toLowerCase()+'-review.json'));
  const [s]=report.studies;
  assert.equal(report.studies.length,1);
  assert.equal(s.id,q);
  assert.equal(replay.q,q);
  assert.equal(report.protocol,digest(protocol));
  assert.equal(review.protocol,report.protocol);
  assert.deepEqual(report.budget,frozen.budget);
  assert.deepEqual(s.version,frozen);
  assert.equal(report.tool,frozen.tool);
  const key=item('fixtures',q,'private','key.json');
  assert.equal(s.controls.key,digest(key));
  assert.equal(read(key).selection,digest(item('fixtures',q,'private','selection.json')));
  assert.equal(s.negative,read(key).negative);
  const {records,negative,arms,paired}=s;
  if(!negative){
    const pilot=s.pilot;
    assert.deepEqual(pilot.records.map(r=>r.round),[1,2,3]);
    for(const row of pilot.records)assert.deepEqual(grade(row,false),row.outcome);
    assert.equal(pilot.correct,pilot.records.filter(r=>r.outcome.hit&&r.outcome.solved).length);
    assert.equal(pilot.difficulty,difficulty(pilot.correct));
  }
  assert.equal(review.reviews.length,9);
  const {seconds,reads,bytes,submission}=report.budget;
  for(const r of records){
    const v=review.reviews.find(a=>a.alias===r.alias);
    assert.deepEqual([r.rank,r.clear,r.peerBlame],[v.rank,v.clear,v.peerBlame]);
    assert.deepEqual([r.before.rank,r.before.peerBlame,r.before.clear],[v.before.rank,v.before.peerBlame,v.before.clear]);
    const calls=r.calls.map(op=>({op}));
    const arm=armFor(r.arm);
    assert(r.calls.every(op=>toolsFor(arm,true).includes(op)));
    const prepay=arm==='A'?0:s.groups.find(g=>g.round===r.round).cost;
    assert.equal(r.prepaid,charge({arm,prepay},calls,true));
    assert(r.ms>=r.before.ms+r.toolMs&&r.toolMs>=r.prepaid);
    assert(r.reads<=reads&&r.bytes<=bytes&&r.before.submission+r.submission<=submission);
    for(const a of [r.before,r]){
      assert.equal(a.within,a.ms<=seconds*1000);
      assert.deepEqual(a.outcome,grade(a,negative));
      if(a.repair.status==='released'){
        assert(!negative&&a.repair.receipt&&a.repair.peer&&a.repair.reopen==='checked');
        assert.equal(a.repair.retained,0);
      }
    }
    const check=negative?verifiedCollection:verifiedSource;
    assert.equal(r.judged,v.level==='exact');
    if(r.judged)assert.deepEqual(r.basis,{op:v.op,member:v.member});
    assert.equal(r.proof,r.judged&&check(r.alias,r.basis,r.evidence,replay));
  }
  assert.deepEqual(summarize(records,negative),{arms,paired,negative});
  return s;
}

// Secondary timing check. Unlike the pre-registered overall comparisons this
// separates the time before participants could know their tool allocation.
export function timing(studies){
  const results={};
  for(const other of ['A','B']){
    const pairs=[];
    for(const s of studies.filter(s=>!s.negative)){
      for(const r of s.records.filter(r=>r.arm==='C')){
        const control=s.records.find(b=>b.round===r.round&&b.arm===other);
        const draftMs=r.before.ms-control.before.ms;
        const totalMs=r.ms-control.ms;
        pairs.push({id:s.id,round:r.round,draftMs,remainingMs:totalMs-draftMs,totalMs});
      }
    }
    const med=key=>median(pairs.map(p=>p[key]));
    results['C-'+other]={pairs,draftMs:med('draftMs'),remainingMs:med('remainingMs'),totalMs:med('totalMs')};
  }
  return results;
}

export function cohort(limit=false){
  const studies=['P1','P2'].map(q=>verify(q,limit));
  if(limit)for(const s of studies)s.id='L'+s.id[1];
  studies.push(verify('P3'));
  const cases=studies.map(({id,pilot,arms,paired})=>({id,classification:pilot?.difficulty??'negative',arms,paired}));
  return {...combine(studies),secondaryTiming:timing(studies),cases};
}

if(process.argv[1]===import.meta.filename){
  console.log(JSON.stringify({main:cohort(),supplement:cohort(true)},null,2));
}
