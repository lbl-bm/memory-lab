import assert from 'node:assert/strict';
import {median} from '../agent-blind/score.mjs';

export const difficulty=count=>['hard','split','split','ceiling'][count];
const arms=['A','B','C'];
const success=r=>r.outcome.hit&&r.outcome.solved;
const sum=(rows,f)=>rows.reduce((total,r)=>total+f(r),0);
const reviewMs=r=>(r.repair.buildMs??0)+(r.repair.ms??0);
const cost=r=>r.ms+reviewMs(r);

// The numerator includes time spent on failures, including failed fixes.
// Judge-only work (controls, pilots, replay, testing the draft) is not an agent cost.
export function metrics(rows,negative=false){
  const count=f=>rows.filter(f).length;
  function transitions(f){
    const before=count(r=>f(r.before)),after=count(f);
    return {before,after,wrong:rows.length-before,gain:count(r=>!f(r.before)&&f(r)),
      loss:count(r=>f(r.before)&&!f(r))};
  }
  const resolved=transitions(success);
  const totalMs=sum(rows,cost);
  return {n:rows.length,first:count(r=>r.outcome.first),top3:count(r=>r.outcome.hit),
    solved:count(r=>r.outcome.solved),verified:count(r=>r.proof&&r.outcome.hit),
    peerBlame:count(r=>r.peerBlame),misEdits:count(r=>r.outcome.wrongEdit),
    abstained:count(r=>r.outcome.abstained),changedPatch:count(r=>r.patch!==r.before.patch),
    diagnosis:transitions(r=>r.outcome.hit),repair:negative?null:transitions(r=>r.outcome.solved),resolved,
    medianMs:median(rows.map(r=>r.ms)),toolMs:median(rows.map(r=>r.toolMs)),totalMs,
    failedMs:sum(rows.filter(r=>!success(r)),cost),validationMs:sum(rows,reviewMs),
    msPerSuccess:resolved.after?totalMs/resolved.after:null};
}

export function summarize(records,negative){
  assert.equal(records.length,9);
  const groups={},ordered={};
  for(const arm of arms){
    const rows=ordered[arm]=records.filter(r=>r.arm===arm).sort((a,b)=>a.round-b.round);
    assert.deepEqual(rows.map(r=>r.round),[1,2,3]);
    groups[arm]=metrics(rows,negative);
  }
  const paired={};
  for(const [a,b] of [['B','A'],['C','A'],['C','B']]){
    const times=f=>ordered[a].map((r,i)=>f(r)-f(ordered[b][i]));
    const deltaMs=times(r=>r.ms);
    paired[a+'-'+b]={resolved:groups[a].resolved.after-groups[b].resolved.after,
      deltaMs,medianMs:median(deltaMs),medianWithValidationMs:median(times(cost))};
  }
  return {negative,arms:groups,paired};
}

export function combine(studies){
  assert.equal(new Set(studies.map(s=>s.id)).size,studies.length);
  const positive=studies.filter(s=>!s.negative),negative=studies.filter(s=>s.negative);
  const challenge=positive.filter(s=>['split','hard'].includes(s.pilot?.difficulty));
  const safe=negative.length>0&&studies.every(s=>s.arms.C.resolved.after>=2&&
    !s.arms.C.peerBlame&&!s.arms.C.misEdits);
  const win=fn=>safe&&challenge.length>=2&&challenge.every(s=>['A','B'].every(b=>fn(s,b,s.paired['C-'+b])));
  const better=win((s,b,p)=>p.resolved>0);
  const cheaper=win((s,b,p)=>p.resolved===0&&p.medianMs<0&&s.arms.C.msPerSuccess<s.arms[b].msPerSuccess);
  const aggregate=list=>Object.fromEntries(arms.map(a=>[a,metrics(list.flatMap(s=>s.records.filter(r=>r.arm===a)))]));
  return {primary:challenge.map(s=>s.id),moreSolved:better,lowerCost:cheaper,
    primaryArms:aggregate(challenge),positiveArms:aggregate(positive)};
}
