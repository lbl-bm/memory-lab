import assert from 'node:assert/strict';
import {join} from 'node:path';
import {digest,read} from '../../toolbox/lib.mjs';
import {comparePredictions} from '../../tools/contrast.mjs';
import {select,classify} from './select.mjs';
import {verify,timing} from '../refutation/summary.mjs';
import {metrics} from '../refutation/score.mjs';
import {grade} from '../ablation/score.mjs';

const base=import.meta.dirname;
const arms=['A','B','C'],file=name=>join(base,name);
const count=(rows,f)=>rows.filter(f).length;
export function selection(){
  const registry=read(file('pilots.json'));
  assert.equal(registry.selected.length,2);
  for(const p of registry.pilots){
    assert.equal(new Set(p.records.map(r=>r.sha)).size,3);
    for(const r of p.records)assert.deepEqual(grade(r,false),r.outcome);
    const {solved}=classify(p);
    assert.equal(p.correct,solved);
    const d=file('fixtures/'+p.q+'/private'),k=read(join(d,'key.json'));
    assert.equal(k.negative,false);
    assert.equal(k.selection,digest(join(d,'selection.json')));
    assert.equal(read(join(d,'selection.json')).freeze,read(file('frozen.json')).baseline);
    assert.deepEqual(k.admission.reasons,[]);
    for(const [side,n] of [['before',3],['after',0]]){
      const c=k.admission[side];
      assert.deepEqual([c.subjects,c.retained,c.peerAlive,c.peerBehavior,c.reopen],[3,n,true,'checked','checked']);
    }
  }
  assert.deepEqual(select(registry.pilots),registry.selected);
  return registry;
}
export function load(q){
  const registry=selection();
  assert(registry.selected.includes(q));
  const s=verify(q,false,base,{protocol:file('protocol.md'),armFor:arm=>arm==='B'?'C':arm});
  assert.deepEqual(s.pilot,registry.pilots.find(p=>p.q===q));
  const k=read(file('fixtures/'+q+'/private/key.json'));
  for(const side of ['old','fixed'])assert.equal(s.controls[side].sha,k.admission.receipts[side].sha256);
  const {reviews}=read(file(q.toLowerCase()+'-review.json'));
  for(const r of s.records){
    assert.equal(!!r.contrast,r.arm==='C');
    if(r.contrast){
      const c=r.contrast;
      assert(['yes','no','unknown'].includes(c.observed));
      assert(c.input>0&&c.output>0&&c.output<=r.bytes);
      assert(r.before.submission+r.submission+c.input<=s.version.budget.submission);
      r.comparison=comparePredictions(c.plan,c.observed);
    }
    const v=reviews.find(v=>v.alias===r.alias);
    Object.assign(r,{level:v.level,overclaim:v.overclaim});
  }
  return s;
}
function summarizeArms(studies){
  const all=studies.flatMap(s=>s.records);
  const review=read(file('contrast-review.json'));
  return Object.fromEntries(arms.map(arm=>{
    const rows=all.filter(r=>r.arm===arm);
    return [arm,{...metrics(rows),
      initialDecisions:Object.fromEntries(['clear','unknown','fault'].map(decision=>{
        const group=rows.filter(r=>r.before.decision===decision);
        return [decision,{n:group.length,
          newHits:count(group,r=>!r.before.outcome.hit&&r.outcome.hit),
          newSolutions:count(group,r=>!(r.before.outcome.hit&&r.before.outcome.solved)&&r.outcome.hit&&r.outcome.solved)}];
      })),
      wrongToCorrectWithProof:count(rows,r=>!r.before.outcome.hit&&r.outcome.hit&&r.proof),
      correctRepairWithEdit:count(rows,r=>!r.before.outcome.solved&&r.outcome.solved&&r.before.patch!==r.patch),
      plans:count(rows,r=>r.contrast),distinguishes:count(rows,r=>r.comparison?.distinguishes),
      reportedRefutation:count(rows,r=>r.comparison?.status==='one-refuted'),
      supportedRefutation:count(rows,r=>{
        if(r.comparison?.status!=='one-refuted')return false;
        const v=review[r.alias];
        return v.different&&v.sound&&v.supported&&v.rejected.includes(r.comparison.rejected[0]);
      }),
      unknown:count(rows,r=>r.contrast?.observed==='unknown'),
      overclaim:count(rows,r=>r.overclaim),late:count(rows,r=>!r.within),
      calls:Object.fromEntries(['trace','check','mem','services'].map(k=>[k,count(rows,r=>r.calls.includes(k))]))}];
  }));
}
export function summarize(studies){
  assert.equal(new Set(studies.map(s=>s.id)).size,studies.length);
  const pilots=selection().pilots;
  const pre=pilots.flatMap(p=>p.records);
  const screeningCost={tickets:pre.length,agentMs:pre.reduce((n,r)=>n+r.ms,0),
    validationMs:pre.reduce((n,r)=>n+(r.repair.buildMs??0)+(r.repair.ms??0),0),
    timeoutsOrFailed:count(pre,r=>r.repair.status==='run-failed')};
  const win=fn=>studies.length>=2&&studies.every(s=>s.arms.C.resolved.after>=2&&
    s.arms.C.peerBlame===0&&['A','B'].every(b=>fn(s,b,s.paired['C-'+b])));
  return {screening:pilots.map(classify),screeningCost,cases:studies.map(s=>({
    id:s.id,arms:summarizeArms([s]),paired:s.paired,timing:timing([s])})),
    all:summarizeArms(studies),timing:timing(studies),
    moreSolved:win((s,b,p)=>p.resolved>0),
    lowerCost:win((s,b,p)=>!p.resolved&&p.medianMs<0&&s.arms.C.msPerSuccess<s.arms[b].msPerSuccess)};
}
if(process.argv[1]===import.meta.filename)console.log(JSON.stringify(summarize(selection().selected.map(load)),null,2));
