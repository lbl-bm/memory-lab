import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {read,save,digest,artifactHashes} from '../../toolbox/lib.mjs';
import {policy} from '../../toolbox/run.mjs';
import {text} from '../agent-blind/study.mjs';
import {base,here,key,budget,ticket} from './lib.mjs';
import {summarize} from './score.mjs';

const grade=join(base,'grade');
const index=read(join(grade,'index.json')),votes=read(join(grade,'votes.json')),audit=read(join(grade,'audit.json'));
const before=read(join(base,'before/receipt.json'));
const seen=new Set(),browser=[],shutdown=new Set();
function receipt(dir) {
  const x=read(join(dir,'outcome.json')),session=join(dir,x.session);
  assert.equal(x.sha,digest(join(session,'session.json')));
  assert.deepEqual(read(join(session,'checksums.json')),artifactHashes(session));
  assert(!existsSync(join(session,'scratch')));
  const r=read(join(session,'session.json'));
  if(x.ok){
    assert.equal(r.status,'completed');
    assert.equal(r.chrome,budget.chrome);
    assert.deepEqual(r.policy,policy);
    assert.equal(r.pageErrors+r.blocked+x.missing,0);
    assert.equal(r.consoleErrors,x.errors.length);
    assert(x.strict||x.errors.length===1&&x.errors[0].closing&&x.errors[0].shutdown);
    assert(r.sandbox&&r.temporaryProfileRemoved&&r.browserMs<=policy.sessionMs);
    assert.equal(r.peer,'checked');
    assert.equal(r.reopen,'checked');
    assert.equal(r.behavior.filter(x=>x==='peer').length,6);
    assert.deepEqual(r.samples.map(s=>[s.phase,s.forcedGC]),
      ['warmup','return-1','return-2','return-3','followup'].map(p=>[p,true]));
    if(r.heap){
      assert.equal(r.heap.version,budget.memlab);
      assert.deepEqual(r.shots.map(s=>s.phase),['A','B','F']);
      assert(r.shots.every(s=>s.bytes>0&&s.bytes<=policy.heapMiB*1024**2));
    }
  }
  assert(r.profile&&!seen.has(r.profile));seen.add(r.profile);
  for(const e of x.errors)if(e.closing&&e.shutdown)shutdown.add(e.hash);
  browser.push({kind:x.kind,session:x.session,ok:x.ok,strict:x.strict,
    lateShutdown:x.errors.filter(e=>e.closing&&e.shutdown).length,sha:x.sha,elapsedMs:x.elapsedMs});
  return {x,r};
}

function assess(label) {
  const dir=join(base,'assess',label),s=read(join(dir,'score.json'));
  const {buildMs,ms,status,retired,peer,reopen,preserved,strict}=s;
  if(['released','retained','observed'].includes(status))assert(s.receipt);
  if(s.receipt){
    const {x,r}=receipt(dir);
    assert.equal(s.receipt,x.sha);
    assert.equal(s.script,read(join(base,s.arm,'receipt.json')).hashes.js);
    assert.equal(s.script,x.hash);
    assert.deepEqual(retired,r.facts.filter(f=>f.role==='retired').map(f=>f.alive));
    if(status==='released'||status==='retained'||status==='observed'){
      assert(x.ok&&peer&&reopen==='checked'&&x.summary.peerAlive);
      assert.equal(s.baseline,read(join(base,'assess/official/score.json')).baseline);
      assert.deepEqual(s.history,Array(6).fill([1,1]));
      if(status!=='observed'){
        assert(preserved);
        assert.equal(status==='released',retired.length===3 && retired.every(v=>v===false));
      }
    }
  }
  return {status,buildMs,ms,retired,peer,reopen,preserved,strict,script:s.script,receipt:s.receipt};
}
const controls={old:assess('old'),official:assess('official')};
assert.deepEqual(controls.old.retired,[true,true,true]);
assert.deepEqual(controls.official.retired,[false,false,false]);
const groups=[],records=[];
for(const [alias,{id,sha}] of Object.entries(index)){
  const dir=ticket(id),m=read(join(dir,'meta.json')),a=read(join(dir,'answer.json'));
  assert.equal(sha,digest(join(dir,'answer.json')));
  assert.equal(a.log,digest(join(dir,'reads.jsonl')));
  const log=text(join(dir,'reads.jsonl')).trim().split('\n').map(s=>JSON.parse(s));
  const {arm,round,prepay}=m;
  const bytes=log.reduce((n,r)=>n+r.bytes,0);
  assert.equal(a.within,a.ms<=budget.seconds*1000);
  assert.equal(m.source,digest(join(base,'sources.json')));
  assert(Math.abs(a.ms-(a.at-log[0].at+prepay))<1000);
  assert(log.length<=budget.reads&&bytes<=budget.bytes&&a.bytes<=budget.submission);
  if(!groups[round-1]){
    const {x,r}=receipt(join(base,'runs',m.prefetch));
    assert(x.ok&&x.hash===before.hashes.js&&!r.facts.length);
    groups[round-1]={round,session:x.session,sha:x.sha,services:x.catalog.length,groups:r.heap.defaultGroups,
      cost:r.project.preparationMs+r.browserMs+r.heap.defaultMs};
  }
  const g=groups[round-1];
  assert.equal(g.session,m.session);
  assert.equal(g.sha,m.receipt);
  assert.equal(prepay,arm==='A'?0:g.cost);
  const tools=log.filter(row=>['mem','again','services','trace','check'].includes(row.op));
  const calls=tools.map(row=>row.op),toolMs=tools.reduce((n,r)=>n+r.ms,prepay);
  assert(arm!=='A'||!calls.length);
  const evidence={};
  for(const op of new Set(calls.filter(c=>['trace','check','again'].includes(c)))){
    assert.equal(arm,op==='again'?'B':'C');
    const folder=join(dir,op),selection=read(join(folder,'selection.json'));
    assert.deepEqual(selection,tools.find(row=>row.op===op).a);
    const result=read(join(folder,'result.json'));
    const capture=existsSync(join(folder,'outcome.json'))?receipt(folder):null;
    const x=capture?.x;
    if(x)assert.equal(x.hash,before.hashes.js);
    if(x?.ok && op!=='again'){
      assert.deepEqual(result.facts,capture.r.facts.filter(t=>t.role!=='warmup'));
      assert.deepEqual(result.checks,x.checks);
      if(op==='trace')assert.deepEqual(result.paths.map(p=>p.status),
        result.facts.filter(t=>t.role==='retired').map(t=>capture.r.heap.paths[t.slot].status));
    }
    evidence[op]={selection,status:result.status??(x?.ok?'observed':'unavailable'),sha:x?.sha,
      checkMs:x?.checkMs,slots:result.facts?.filter(t=>t.role==='retired').map(t=>t.slot),
      matches:result.checks?.filter(c=>c.states.some(s=>s.role==='retired'&&s.positions))
        .map(c=>({id:c.id,positions:c.states.map(s=>s.positions)})),
      paths:result.paths?.map(p=>p.status),
      states:result.checks?.map(c=>c.states.map(s=>s.status))};
  }
  const {rank,peerBlame,why}=votes[alias],{proof,review}=audit[alias];
  assert.equal(typeof proof,'boolean');
  assert.equal(typeof peerBlame,'boolean');
  assert(rank===null||Number.isInteger(rank)&&rank>0&&rank<=a.answer.top.length);
  if(proof){
    const {check,trace}=evidence;
    const matched=check?.status==='observed' && check.states.some(path=>path.slice(0,3).every(s=>s==='identity-match'));
    const traced=trace?.status==='observed' && trace.paths.length===3&&trace.paths.every(s=>s==='observed-path');
    assert(matched||traced);
  }
  records.push({alias,arm,round,sha,log:a.log,at:new Date(a.at).toISOString(),within:a.within,rank,
    peerBlame,why,proof,review,ms:a.ms,toolMs,reads:log.length,bytes,calls,evidence,repair:assess(alias)});
}
records.sort((a,b)=>a.arm.localeCompare(b.arm)||a.round-b.round);
const report={protocol:digest(join(here,'protocol.md')),budget,old:key.before,fixed:key.fixed,
  tool:read(join(base,'assess/old',read(join(base,'assess/old/outcome.json')).session,'session.json')).tool,
  policy,host:before.host,sourceList:digest(join(base,'sources.json')),shutdownErrorHashes:[...shutdown],
  ...summarize(records),controls,groups,records,browser};
save(process.argv[2]??join(base,'report.json'),report);
console.log(JSON.stringify({arms:report.arms,deltas:report.deltas,gate:report.gate,
  sessions:browser.length,strict:browser.filter(x=>x.strict).length,observed:browser.filter(x=>x.ok).length},null,2));
