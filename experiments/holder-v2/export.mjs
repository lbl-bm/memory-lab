import assert from 'node:assert/strict';
import {join} from 'node:path';
import {digest,read,save,root,artifactHashes} from '../../toolbox/lib.mjs';
import {verifySession,summary} from '../../toolbox/review.mjs';
import {policy} from '../../toolbox/run.mjs';
import {median} from '../agent-blind/score.mjs';
const dir=join(root,'runs/holder-v2'),here=import.meta.dirname;
const intake=read(join(here,'intake.json')),mapping=read(join(here,'batches.json'));
const profiles=new Set(),isolates=new Set(),cases={};
for(const [id,name] of Object.entries(mapping.batches)) {
  const work=join(dir,name),{rows,claims}=read(join(work,'results.json'));
  assert.equal(rows.length,12);
  const compact=[];
  for (const [i,r] of rows.entries()) {
    assert.deepEqual(r,read(join(work,'row-'+i+'.json')));
    assert.equal(r.kind,i%2?'fixed':'before');
    assert.equal(r.instrument,i>=6);
    assert.equal(r.round,Math.floor(i/2)%3+1);
    const path=join(work,r.session);
    assert.equal(digest(join(path,'session.json')),r.sha256);
    const raw=read(join(path,'session.json'));
    assert.deepEqual(read(join(path,'checksums.json')),artifactHashes(path));
    assert.equal(raw.chrome,intake.chrome);
    assert.equal(raw.tool.node,intake.node);
    assert(raw.sandbox && raw.temporaryProfileRemoved && !raw.blocked && !raw.pageErrors);
    assert(!profiles.has(raw.profile)&&!isolates.has(raw.isolate));
    profiles.add(raw.profile);isolates.add(raw.isolate);
    assert.deepEqual(raw.policy,policy);
    assert.equal(raw.peer,'checked');assert.equal(raw.reopen,'checked');
    assert.deepEqual(raw.samples.map(s=>s.forcedGC),Array(5).fill(true));
    assert.equal(raw.status,'completed');
    assert.equal(summary(raw).peerAlive,true);
    assert.equal(raw.facts.filter(t=>t.role==='retired'&&t.ended).length,3);
    assert.equal(raw.baselineHash,read(join(work,rows[0].session,'session.json')).baselineHash);
    assert.equal(r.summary.retained,summary(raw).retained);
    assert.equal(r.script??r.revision,rows[i%2].script??rows[i%2].revision);
    let strict=false;
    try {verifySession(path);strict=true;}catch(err) {
      assert(id==='V1' && r.strict===false && raw.consoleErrors===1 && r.errors.length===1 &&
        r.errors[0].shutdownMessage && r.missing===0 && String(err.message).slice(0,180)===r.rejection);
    }
    const checks=r.checks?.map(c=>{
      assert.equal(c.states.length,4);
      assert.deepEqual(c.states.map(s=>s.role),['retired','retired','retired','companion']);
      assert(!c.states.some(s=>s.status==='observation-mismatch'));
      return {id:c.id,status:c.states.map(s=>s.status),problem:c.problem,
        positions:c.states.map(s=>s.positions??null)};
    });
    if(r.instrument)assert.deepEqual(checks.map(x=>x.id),claims.map(c=>c.id));
    compact.push({kind:r.kind,round:r.round,check:r.instrument,at:raw.started,sha256:r.sha256,
      script:r.script??r.revision,scenario:raw.project.scenarioHash,strict,consoleErrors:raw.consoleErrors,
      errors:r.errors,retained:r.summary.retained,peer:r.summary.peerAlive,reopen:r.summary.reopen,
      elapsedMs:r.elapsedMs,checkMs:r.checkMs,checks});
  }
  const delta=compact.slice(6).map((r,i)=>r.elapsedMs-compact[i].elapsedMs);
  const parity=compact.slice(6).every((r,i)=>r.retained===compact[i].retained);
  const paired=compact.every(r=>r.retained===(r.kind==='fixed'?0:3));
  const entry=cases[id]={strict:compact.every(r=>r.strict),parity,paired,claims,rows:compact,
    checkMedianMs:median(compact.slice(6).map(r=>r.checkMs)),sessionDeltaMedianMs:median(delta)};
  if(id==='G1'||id==='V1'){
    const folder=join(dir,'desks',id);
    const sealed=read(join(folder,'sealed.json')),votes=read(join(folder,'votes.json'));
    assert.equal(sealed.key,digest(join(dir,id,'private/key.json')));
    entry.source=sealed;
    for(const [i,item] of sealed.receipts.entries()) {
      const task=join(folder,id+'-'+(i+1));
      assert.equal(item.log,digest(join(task,'reads.jsonl')));
      assert.equal(item.answer,digest(join(task,'answer.json')));
      assert(item.within && item.reads<=22 && item.bytes<=98304);
      const vote=votes[item.alias];
      assert(vote && (vote.rank===null||item.sites[vote.rank-1]));
      item.vote=vote;
    }
  }
  console.log(id,'strict',entry.strict,'parity',parity,'paired',paired,'checkMs',entry.checkMedianMs,'deltaMs',entry.sessionDeltaMedianMs);
}
assert.equal(profiles.size,48);
const builds=['before','fixed'].map(k=>read(join(dir,'V1/private',k,'receipt.json')));
save(process.argv[2],{format:'holder-batch/1',intake,builds,cases});
