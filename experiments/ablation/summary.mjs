// Descriptive tables from sealed reports. Never reads a desk or updates a score.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {read} from '../../toolbox/lib.mjs';
import {median} from '../agent-blind/score.mjs';
import {combine,summarize} from './score.mjs';

// Count each submitted path once on a replay-verified subject. Do not infer
// a holder's absence when an object was collected or a traversal failed.
export function paths(study,replay){
  assert.equal(study.id,replay.q);
  const result={checked:0,match:0,excluded:0,unresolved:0,unverified:0};
  const verified=replay.groups.filter(g=>g.verified).flatMap(g=>g.sources);
  for(const row of study.records){
    const run=row.evidence.check;
    if(!run)continue;
    const matches=verified.filter(s=>s.alias===row.alias&&s.op==='check'&&s.sha===run.sha);
    if(matches.length!==1){result.unverified++;continue;}
    const item=matches[0].member?run.also:run;
    for(const [i,states] of item.states.entries()){
      result.checked++;
      const all=status=>!item.issues[i]&&states.length===4&&states.slice(0,3).every(s=>s===status);
      if(all('identity-match'))result.match++;
      else if(all('not-in-path'))result.excluded++;
      else result.unresolved++;
    }
  }
  return result;
}

export function summary(studies){
  assert.deepEqual(studies.map(s=>s.id).sort(),['K1','K2','K3']);
  const positives=studies.filter(s=>!s.negative),negative=studies.filter(s=>s.negative);
  assert(positives.length===2&&negative.length===1);
  const rows=positives.flatMap(s=>s.records);
  const result={};
  for(const s of studies){
    const expected=summarize(s.records,s.negative);
    assert.deepEqual(s.arms,expected.arms);
    assert.deepEqual(s.paired,expected.paired);
  }
  for(const [arm,control] of Object.entries(negative[0].arms)){
    const subjects=rows.filter(r=>r.arm===arm);
    const n=f=>subjects.filter(f).length;
    const count=field=>({before:n(r=>r.before.outcome[field]),after:n(r=>r.outcome[field]),
      gain:n(r=>!r.before.outcome[field]&&r.outcome[field]),loss:n(r=>r.before.outcome[field]&&!r.outcome[field])});
    result[arm]={diagnosis:count('hit'),first:count('first'),repair:count('solved'),verified:n(r=>r.proof&&r.outcome.hit),
      editsChanged:n(r=>r.patch!==r.before.patch),peerBlame:n(r=>r.peerBlame),medianMs:median(subjects.map(r=>r.ms)),
      toolMs:median(subjects.map(r=>r.toolMs)),cleared:control.solved,misEdits:control.misEdits,
      passed:studies.filter(s=>s.arms[arm].gate).map(s=>s.id)};
  }
  const captureMs=Object.fromEntries(['trace','check'].map(op=>[op,
    median(rows.map(r=>r.evidence[op]?.elapsedMs).filter(Number.isFinite))]));
  return {positiveN:6,negativeN:3,arms:result,...combine(studies),captureMs};
}

if(process.argv[1]===import.meta.filename){
  const studies=['k1','k2','k3'].map(id=>read(join(import.meta.dirname,id+'-results.json')).studies[0]);
  const pathCounts=Object.fromEntries(studies.filter(s=>!s.negative).map(s=>[s.id,
    paths(s,read(join(import.meta.dirname,s.id.toLowerCase()+'-audit.json')))]));
  console.log(JSON.stringify({...summary(studies),pathCounts},null,2));
}
