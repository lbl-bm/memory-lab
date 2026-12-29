// Small receipts only. Keep the pre-test strata and denominators visible.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {read,digest} from '../../toolbox/lib.mjs';
import {verify,timing} from '../refutation/summary.mjs';
import {metrics} from '../refutation/score.mjs';

const base=import.meta.dirname;
const arms=['A','B','C'];
const count=(rows,f)=>rows.filter(f).length;

export function load(q){
  const s=verify(q,false,base);
  assert.equal(s.negative,false);
  const dir=join(base,'fixtures',q,'private');
  const {admission:comparison}=read(join(dir,'key.json'));
  for(const side of ['old','fixed']){
    assert.equal(s.controls[side].sha,comparison.receipts[side].sha256);
  }
  assert.deepEqual(comparison.reasons,[]);
  for(const [row,n] of [[comparison.before,3],[comparison.after,0]]){
    assert.deepEqual([row.subjects,row.retained,row.peerAlive,row.peerBehavior,row.reopen],[3,n,true,'checked','checked']);
  }
  const selection=read(join(dir,'selection.json'));
  assert.equal(selection.freeze,'f98017860e113ac8bace36aa0bb46a9f75e4be26');
  const {reviews}=read(join(base,q.toLowerCase()+'-review.json'));
  for(const r of s.records){
    const {level,overclaim}=reviews.find(v=>v.alias===r.alias);
    Object.assign(r,{level,overclaim});
  }
  return s;
}

function aggregate(studies){
  const rows=studies.flatMap(s=>s.records);
  return Object.fromEntries(arms.map(a=>{
    const rs=rows.filter(r=>r.arm===a);
    const levels=Object.fromEntries(['none','other','path','exact'].map(k=>[k,count(rs,r=>r.level===k)]));
    assert.equal(Object.values(levels).reduce((a,b)=>a+b),rs.length);
    const decisions=Object.fromEntries(['fault','unknown','clear'].map(key=>[key,count(rs,r=>r.decision===key)]));
    assert.equal(Object.values(decisions).reduce((a,b)=>a+b),rs.length);
    return [a,{...metrics(rs),levels,decisions,overclaims:count(rs,r=>r.overclaim),
      beyondBudget:count(rs,r=>!r.within),
      withDynamicPages:count(rs,r=>r.level!=='none'),
      changedDecision:count(rs,r=>r.decision!==r.before.decision),
      verifiedCorrection:count(rs,r=>!r.before.outcome.hit&&r.outcome.hit&&r.proof),
      repairGainWithEdit:count(rs,r=>!r.before.outcome.solved&&r.outcome.solved&&r.before.patch!==r.patch)}];
  }));
}

export function summarize(studies){
  assert.equal(new Set(studies.map(s=>s.id)).size,studies.length);
  const main=studies.filter(s=>s.pilot.difficulty!=='ceiling');
  const support=f=>main.length>=2&&main.every(s=>s.arms.C.resolved.after>=2&&
    !s.arms.C.peerBlame&&['A','B'].every(b=>f(s,b,s.paired['C-'+b])));
  const cases=studies.map(s=>{
    const {id,pilot,paired}=s;
    const rows=pilot.records;
    return {id,pilot:{difficulty:pilot.difficulty,first:count(rows,r=>r.outcome.first),
      hit:count(rows,r=>r.outcome.hit),repair:count(rows,r=>r.outcome.solved),resolved:pilot.correct},
      arms:aggregate([s]),paired,timing:timing([s])};
  });
  return {protocol:digest(join(base,'protocol.md')),cases,primary:main.map(s=>s.id),
    moreSolved:support((s,b,p)=>p.resolved>0),
    lowerCost:support((s,b,p)=>!p.resolved&&p.medianMs<0&&s.arms.C.msPerSuccess<s.arms[b].msPerSuccess),
    primaryArms:aggregate(main),primaryTiming:timing(main),all:aggregate(studies)};
}

if(process.argv[1]===import.meta.filename){
  console.log(JSON.stringify(summarize(['P1','P2','P3'].map(load)),null,2));
}
