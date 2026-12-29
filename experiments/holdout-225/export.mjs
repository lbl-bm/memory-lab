import assert from 'node:assert/strict';
import {join,dirname} from 'node:path';
import {existsSync} from 'node:fs';
import {read,save,digest,files,buildInfo} from '../../toolbox/lib.mjs';
import {verifySession,compare} from '../../toolbox/review.mjs';
import {policy} from '../../toolbox/run.mjs';
import {text,checksum} from '../agent-blind/study.mjs';
import {here,budget,frozen,question,ticket,verifyFreeze,operation,fixtureKey,isCalibration,joint,ablation,refutation} from './lib.mjs';
import {verifyPair,snapshot,toolsFor,charge} from '../ablation/record.mjs';
import * as stress from '../refutation/score.mjs';
import * as trial from '../ablation/score.mjs';
import {evaluate,combine} from './score.mjs';
import {verifiedSource} from '../joint/binding.mjs';

const profiles=new Set(),isolates=new Set(),tool=buildInfo().digest;
const failures=[];
function session(dir,sha){
  const file=join(dir,'session.json');
  assert.equal(digest(file),sha);
  const r=read(file);
  assert.equal(r.tool.digest,tool);
  assert.deepEqual(r.policy,policy);
  assert(!existsSync(join(dir,'scratch')));
  if(r.status!=='completed'){
    failures.push({sha,stage:r.stage,mode:r.mode,chrome:r.chrome??null,
      cleanupConfirmed:r.temporaryProfileRemoved,profileRecorded:!!r.profile});
    return r;
  }
  assert.equal(r.chrome,budget.chrome);
  assert(r.sandbox&&r.temporaryProfileRemoved);
  assert(r.profile&&r.isolate&&!profiles.has(r.profile)&&!isolates.has(r.isolate));
  profiles.add(r.profile);isolates.add(r.isolate);
  verifySession(dir);
  return r;
}
function receipt(dir){
  const x=read(join(dir,'outcome.json')),r=session(join(dir,x.session),x.sha);
  assert.equal(x.ok,r.status==='completed');
  assert.equal(x.strict,x.ok);
  return {x,r};
}

function confirmMember(result,x,all,op,heap){
  assert.deepEqual(result.facts,all.filter(t=>t.role!=='warmup'));
  assert.deepEqual(result.checks,x.checks);
  assert.deepEqual(result.operation,x.operation);
  if(joint&&x.reason){
    assert.equal(result.reason,x.reason);
    assert.deepEqual(x.operation,[]);
    assert.deepEqual(result.facts,[]);
    assert.deepEqual(op==='check'?result.checks:result.paths,[]);
    return;
  }
  if(x.operation!=null){
    assert.deepEqual(x.operation.map(s=>s.round),Array.from({length:policy.cycles+1},(_,i)=>i));
    for(const s of x.operation){
      assert([s.before,s.matched,s.after].every(n=>Number.isInteger(n)&&n>=0));
      assert(s.matched>=1&&s.newInScope===1&&['left-scope','still-in-scope'].includes(s.exit));
    }
  }
  const facts=result.facts.filter(t=>t.role==='retired');
  if(op==='trace'){
    assert.equal(result.paths.length,facts.length);
    facts.forEach((t,i)=>{
      const p=heap.paths[t.slot];
      assert.equal(result.paths[i].status,p.status);
      assert.equal(result.paths[i].id,p.id);
      assert.deepEqual(result.paths[i].path,p.path?.map(n=>[n.id,n.name,n.to?.type??null,n.to?.name??null]));
    });
  }else if(joint){
    const order=[...facts,...result.facts.filter(t=>t.role==='companion')];
    for(const c of result.checks)assert.deepEqual(c.states.map(t=>[t.phase,t.role]),order.map(t=>[t.phase,t.role]));
  }
}

function observation(result,x){
  const targets=result.facts?.filter(t=>t.role==='retired');
  const status=joint&&result.reason?'inconclusive':result.status??(x?.ok?'observed':'unavailable');
  return {operation:x?.operation,status,reason:result.reason,slots:targets?.map(t=>t.slot),
    alive:joint?targets?.map(t=>t.alive):undefined,
    peerAlive:joint?result.facts?.find(t=>t.role==='companion')?.alive:undefined,
    issues:result.checks?.map(c=>c.problem),
    matches:result.checks?.filter(c=>c.states.some(s=>s.role==='retired'&&s.positions))
      .map(c=>({id:c.id,positions:c.states.map(s=>s.positions)})),
    paths:result.paths?.map(p=>p.status),
    observed:result.paths?.map(p=>p.path?{id:p.id,edges:p.path.slice(-6,-1).map(n=>n[3])}:null),
    states:result.checks?.map(c=>c.states.map(s=>s.status))};
}

function study(q){
  const base=question(q,{archive:true}),grade=join(base,'grade'),pub=join(base,'public');
  const index=read(join(grade,'index.json')),votes=read(join(grade,'votes.json')),audit=read(join(grade,'audit.json'));
  const source=join(base,'sources.json'),adm=read(join(base,'admission.json'));
  assert.deepEqual(Object.values(index).map(m=>m.id).sort(),read(join(base,'deck.json')).sort());
  assert.equal(read(source).sha,checksum(files(pub).map(f=>[f,digest(join(pub,f))])));
  assert.equal(adm.key,digest(fixtureKey(q)));
  const control=side=>session(dirname(join(base,'private',adm[side].file)),adm[side].sha);
  const before=control('old'),fixed=control('fixed');
  const negative=ablation&&!!adm.negative;
  if(ablation)assert.equal(negative,read(fixtureKey(q)).negative===true);
  assert.deepEqual((negative?compare(fixed,before):compare(before,fixed)).reasons,[]);
  function assess(alias,expected=index[alias].sha){
    const dir=join(base,'assess',alias),s=read(join(dir,'score.json'));
    assert.equal(s.sha,expected);
    if(s.receipt){
      const r=session(join(dir,s.session),s.receipt);
      if(['released','retained'].includes(s.status)){
        const {after,reasons}=compare(before,r);
        assert.equal(s.retained,after.retained);
        assert.deepEqual(s.reasons,reasons);
        assert.equal(s.status==='released',!reasons.length);
      }
    }else assert(!['released','retained'].includes(s.status));
    const {status,ms,buildMs,receipt,retained,peer,reopen,script}=s;
    return {status,ms,buildMs,receipt,retained,peer,reopen,script};
  }
  const replay=operation?read(join(base,'audit.json')):undefined;
  if(replay){
    assert.equal(replay.q,q);
    assert.deepEqual(replay.policy,policy);
    assert.equal(replay.chrome,budget.chrome);
    for(const group of replay.groups.filter(g=>g.verified)){
      assert.deepEqual(group.reasons,[]);
      for(const side of ['old','fixed']){
        const t=group[side];
        assert.equal(t.script,adm[side].script);
        assert(t.same&&t.opened.length===4&&t.opened.every(Boolean)&&t.peer.length===6&&t.peer.every(Boolean));
        assert.deepEqual(t.alive,Array(3).fill(side===(negative?'fixed':'old')));
        assert(t.cleanup&&t.peerAlive&&t.peerBehavior==='checked'&&t.reopen==='checked');
        assert.equal(digest(join(base,'audits',t.session,'session.json')),t.sha);
      }
    }
  }
  const groups=[],records=[];
  for(const [alias,{id,sha}] of Object.entries(index)){
    const dir=ticket(id),m=read(join(dir,'meta.json')),a=read(join(dir,'answer.json'));
    assert.equal(sha,digest(join(dir,'answer.json')));
    assert.equal(a.log,digest(join(dir,'reads.jsonl')));
    const log=text(join(dir,'reads.jsonl')).trim().split('\n').map(s=>JSON.parse(s));
    const {arm,round,prepay}=m;
    assert.equal(m.q,q);
    const bytes=log.reduce((n,r)=>n+r.bytes,0);
    assert.equal(a.within,a.ms<=budget.seconds*1000);
    assert.equal(m.source,digest(join(base,'sources.json')));
    const prepaid=charge(m,log,refutation);
    assert(Math.abs(a.ms-(a.at-log[0].at+prepaid))<1000);
    assert(log.length<=budget.reads&&bytes<=budget.bytes&&a.bytes<=budget.submission);
    if(!groups[round-1]){
      const {x,r}=receipt(join(base,'runs',m.prefetch));
      assert(x.ok&&r.project.scriptHash===before.project.scriptHash&&!r.facts.length);
      groups[round-1]={round,session:x.session,sha:x.sha,services:x.catalog.length,groups:r.heap.defaultGroups,
        cost:r.project.preparationMs+r.browserMs+r.heap.defaultMs};
    }
    const g=groups[round-1];
    assert.equal(g.session,m.session);
    assert.equal(g.sha,m.receipt);
    assert.equal(prepay,arm==='A'?0:g.cost);
    const tools=log.filter(row=>['mem','again','services','trace','check'].includes(row.op));
    const calls=tools.map(row=>row.op),toolMs=tools.reduce((n,r)=>n+r.ms,prepaid);
    assert(arm!=='A'||!calls.length);
    const evidence={};
    for(const op of new Set(calls.filter(c=>['trace','check','again'].includes(c)))){
      if(ablation)assert(toolsFor(arm,refutation).includes(op));
      else assert.equal(arm,op==='again'?'B':'C');
      const folder=join(dir,op),selection=read(join(folder,'selection.json'));
      assert.deepEqual(selection,tools.find(row=>row.op===op).a);
      const result=read(join(folder,'result.json'));
      const capture=existsSync(join(folder,'outcome.json'))?receipt(folder):null;
      const x=capture?.x;
      if(x)assert.equal(capture.r.project.scriptHash,before.project.scriptHash);
      if(x?.ok && op!=='again'){
        assert.equal(x.kind,op);
        confirmMember(result,x,capture.r.facts,op,capture.r.heap);
        if(joint){
          assert.deepEqual(result.links,x.links);
          assert.deepEqual(result.also,x.also);
          assert.equal(!!selection.also,!!x.also);
          if(x.also)confirmMember(result.also,x.also,capture.r.related,op,capture.r.heap);
        }
      }
      evidence[op]={selection,sha:x?.sha,checkMs:x?.checkMs,elapsedMs:x?.elapsedMs,...observation(result,x),
        links:x?.links,also:x?.also?observation(result.also,{...x.also,ok:x.ok}):undefined};
    }
    const {rank,peerBlame,why}=votes[alias],{proof:judged,review}=audit[alias];
    let proof=judged;
    assert.equal(typeof proof,'boolean');
    assert.equal(typeof peerBlame,'boolean');
    assert(rank===null||Number.isInteger(rank)&&rank>0&&rank<=a.answer.top.length);
    if(proof)assert(ablation?['C','D','E'].includes(arm):arm==='C');
    if(proof&&joint){
      proof=(negative?trial.verifiedCollection:verifiedSource)(alias,audit[alias],evidence,replay);
    }else if(proof){
      const {check,trace}=evidence;
      const matched=check?.status==='observed' && check.states.some(path=>path.slice(0,3).every(s=>s==='identity-match'));
      const traced=trace?.status==='observed' && trace.paths.length===3&&trace.paths.every(s=>s==='observed-path');
      assert(matched||traced);
      if(replay)proof=replay.groups.some(g=>g.verified&&g.sources.some(s=>
        s.alias===alias&&s.sha===evidence[s.op]?.sha&&(s.op==='check'?matched:traced)&&
        evidence[s.op].operation?.length===policy.cycles+1));
    }
    records.push({alias,arm,round,sha,log:a.log,at:new Date(a.at).toISOString(),within:a.within,rank,
      peerBlame,why,proof,review,judged:operation?judged:undefined,
      basis:joint&&judged?{op:audit[alias].op,member:audit[alias].member}:undefined,
      ms:a.ms,toolMs,reads:log.length,bytes,calls,evidence,repair:assess(alias)});
    if(ablation){
      const ref=index[alias].initial;
      const {initial,boundary}=verifyPair(dir,budget,ref.sha,refutation);
      const prior={alias:ref.alias,sha:ref.sha,...snapshot(initial),...votes[ref.alias],within:initial.within,
        ms:initial.ms,reads:boundary,repair:assess(ref.alias,ref.sha)};
      assert(prior.rank===null||Number.isInteger(prior.rank)&&prior.rank>=1&&prior.rank<=initial.answer.top.length);
      prior.outcome=trial.grade(prior,negative);
      const row=records.at(-1);
      if(refutation){
        row.prepaid=prepaid;
        prior.note=initial.answer.note;
      }
      Object.assign(row,snapshot(a),{clear:votes[alias].clear,before:prior,note:a.answer.note});
      row.outcome=trial.grade(row,negative);
    }
  }
  records.sort((a,b)=>a.arm.localeCompare(b.arm)||a.round-b.round);
  const metrics=refutation?stress.summarize(records,negative):ablation?trial.summarize(records,negative):evaluate(records);
  if(refutation&&!negative)metrics.pilot=read(join(base,'pilot/class.json'));
  return {id:q,version:adm.version,controls:{old:adm.old,fixed:adm.fixed,key:adm.key},groups,records,...metrics};
}

verifyFreeze();
const studies=process.argv.slice(3).map(study);
const report={frozen:operation?studies.find(s=>!isCalibration(s.id))?.version.commit??null:frozen,
  protocol:digest(join(here,'protocol.md')),tool,budget,policy,
  sessions:profiles.size,failures,...(refutation?stress.combine(studies):ablation?trial.combine(studies):combine(studies)),studies};
save(process.argv[2],report);
if(ablation)console.log('sessions',report.sessions,studies.map(s=>[s.id,Object.values(s.arms).map(a=>[a.top3,a.solved,a.verified].join('/'))]));
else console.log({sessions:report.sessions,arms:report.arms,paired:report.paired,passed:report.passed});
