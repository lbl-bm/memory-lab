import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {root,read,digest} from '../toolbox/lib.mjs';
import {selection,load,summarize} from '../experiments/rivals/summary.mjs';

const dir=join(root,'experiments/rivals');
const registry=selection();
const studies=registry.selected.map(load);
const summary=summarize(studies);
const archive=read(join(dir,'receipts.json'));
const rows=archive.cases.flatMap(c=>c.records);

test('the collector and check were frozen and each pilot used independently reproducible releases',()=>{
  const frozen=read(join(dir,'frozen.json'));
  assert.equal(frozen.baseline,'01f5d218e0f21ef202c0cb138396849189c6bd17');
  assert.equal(frozen.collection,read(join(dir,'../refutation/frozen.json')).tool);
  for(const [file,sha] of Object.entries(frozen.input))assert.equal(digest(join(dir,file)),sha);
  const builds=read(join(dir,'rebuild.json'));
  for(const p of registry.pilots){
    const k=join(dir,'fixtures',p.q,'private/key.json');
    const controls=read(k).admission.receipts;
    const b=builds[p.q];
    assert.equal(b.src,p.source);
    assert.equal(b.key,digest(k));
    assert.deepEqual(b.comparison.reasons,[]);
    assert.deepEqual([b.comparison.before.retained,b.comparison.after.retained],[3,0]);
    for(const side of ['old','fixed']){
      assert.equal(b.controls[side].script,controls[side].script);
      assert.notEqual(b.controls[side].sha,controls[side].sha256);
      assert.deepEqual([b.controls[side].peer,b.controls[side].reopen],['checked','checked']);
    }
  }
  assert.equal(summary.screening.filter(p=>registry.selected.includes(p.id)&&p.split).length,2);
  assert.deepEqual(registry.selected,['R1','R18']);
  assert.equal(summary.screeningCost.tickets,54);
  assert.equal(summary.screeningCost.timeoutsOrFailed,2);
});

test('independent source pilots precede selection and 18 new tickets with sealed drafts',()=>{
  const seal=Date.parse(registry.sealed);
  assert.equal(rows.length,registry.pilots.length*3+18);
  assert.equal(archive.answers,rows.length);
  assert.equal(new Set(rows.flatMap(r=>[r.initial,r.sha])).size,2*rows.length);
  for(const c of archive.cases){
    const pilot=registry.pilots.find(p=>p.q===c.id),s=studies.find(s=>s.id===c.id);
    assert.equal(c.source,pilot.source);
    assert.equal(c.records.length,s?12:3);
    for(const r of c.records){
      const pre=r.phase==='pilot';
      const score=(pre?pilot:s).records.find(x=>x.sha===r.sha);
      assert.equal(r.arm,pre?'A':score.arm);
      assert.equal(r.round,score.round);
      assert(pre?r.submitted<seal:r.opened>seal);
      assert(r.opened<=r.locked&&r.locked<=r.submitted);
      assert(r.bytes<=96*1024&&r.reads<=22);
      assert.equal(!!r.predicted,r.arm==='C');
      if(r.predicted){
        assert(r.locked<=r.predicted&&r.predicted<=r.submitted);
        if(r.nextObservation!=null)assert(r.predicted<=r.nextObservation&&r.nextObservation<=r.submitted);
      }
      if(!pre)assert.deepEqual([r.reads,r.bytes,r.initial],[score.reads,score.bytes,score.before.sha]);
    }
  }
});

test('every successful repair releases all three targets and preserves the peer and reopening',()=>{
  const sessions=archive.cases.flatMap(c=>c.sessions);
  assert.equal(archive.receipts,sessions.length);
  assert.equal(new Set(sessions.map(r=>r.sha)).size,sessions.length);
  assert.equal(archive.profiles,sessions.length);
  assert(archive.isolates>=sessions.filter(x=>x.status==='completed').length);
  const completed=new Set(sessions.filter(s=>s.status==='completed').map(s=>s.sha));
  for(const r of rows)for(const x of [r.initialRepair,r.final]){
    if(x?.status!=='released')continue;
    assert(completed.has(x.receipt));
    assert.deepEqual([x.retained,x.peer,x.behavior,x.reopen],[0,true,'checked','checked']);
  }
});

test('credit only same-ticket diagnosis and repair, charge failed attempts and final validation',()=>{
  assert.deepEqual([summary.moreSolved,summary.lowerCost],[false,false]);
  assert.deepEqual(['A','B','C'].map(a=>{
    const g=summary.all[a];
    return [g.diagnosis.after,g.repair.after,g.resolved.after,g.verified,g.peerBlame];
  }),[[5,2,2,0,0],[4,2,1,3,0],[3,3,0,3,0]]);
  for(const [arm,g] of Object.entries(summary.all)){
    const tickets=studies.flatMap(s=>s.records.filter(r=>r.arm===arm));
    const success=r=>r.outcome.hit&&r.outcome.solved;
    assert.equal(tickets.length,6);
    assert.equal(g.resolved.gain,tickets.filter(r=>!success(r.before)&&success(r)).length);
    assert.equal(g.resolved.loss,tickets.filter(r=>success(r.before)&&!success(r)).length);
    const decisions=Object.values(g.initialDecisions);
    assert.equal(decisions.reduce((n,c)=>n+c.n,0),tickets.length);
    assert.equal(decisions.reduce((n,c)=>n+c.newHits,0),g.diagnosis.gain);
    assert.equal(decisions.reduce((n,c)=>n+c.newSolutions,0),g.resolved.gain);
    const n=tickets.filter(success).length;
    assert.equal(g.resolved.after,n);
    const cost=tickets.reduce((t,r)=>t+r.ms+(r.repair.buildMs??0)+(r.repair.ms??0),0);
    assert.equal(g.totalMs,cost);
    assert.equal(g.msPerSuccess,n?cost/n:null);
    assert.equal(g.plans,arm==='C'?6:0);
  }
});

test('secondary review distinguishes a self-reported rejection from evidence',()=>{
  const review=read(join(dir,'contrast-review.json'));
  assert.equal(summary.all.C.reportedRefutation,6);
  assert.equal(summary.all.C.supportedRefutation,5);
  assert.equal(summary.all.C.initialDecisions.clear.newSolutions,0);
  const rows=studies.flatMap(s=>s.records.filter(r=>r.contrast));
  assert.deepEqual(Object.keys(review).sort(),rows.map(r=>r.alias).sort());
  for(const r of rows){
    const v=review[r.alias];
    for(const flag of [v.different,v.sound,v.supported])assert.equal(typeof flag,'boolean');
    assert(['same','diagnosis','repair','both'].includes(v.change));
    assert(v.why.trim().length>0);
    assert(v.rejected.every(x=>x===1||x===2));
    if(!v.supported)assert.deepEqual(v.rejected,[]);
    if(r.contrast.observed==='unknown')assert.equal(v.supported,false);
  }
});
