// No generated outcome is substituted for a historical agent decision. The
// harness receives messages. There is no claim of delivery to a former agent.
import assert from 'node:assert/strict';
import {join,dirname} from 'node:path';
import {read,digest,root,save} from '../../toolbox/lib.mjs';
import {hash} from '../../src/config.mjs';
import {id} from '../../toolbox/natural/client.mjs';
import {readJournal} from '../../toolbox/natural/read.mjs';
import {reportJournal} from '../../toolbox/natural/report.mjs';
import {checkTypes} from './types.mjs';

export async function verifyRecords(journal,out,runs,versions){
  const directory=join(out,'journal');
  const evidence=row=>({dir:join(root,row.session),sha:row.sessionHash});
  const readBack=()=>readJournal(directory,'replay');
  const drain=async()=>{
    assert(await journal.drain());
    const {errors,dropped}=journal.health();
    assert.equal(errors+dropped,0);
  };
  await drain();
  const raw=readBack();
  assert.equal(raw.counts.submission,7);
  assert.equal(raw.counts.delivery,7);
  for(const row of runs){
    const check=raw.events.find(e=>e.type==='check'&&e.sessionHash===row.sessionHash);
    assert(check&&check.basis==='post-heap'&&check.state==='done');
    assert.equal(check.message,read(join(root,row.receipt)).repairCoverage.message);
    assert(raw.events.some(e=>e.type==='delivery'&&e.checkId===check.checkId&&e.state==='returned'));
  }

  const home=join(root,'runs/active-check-ab/B24');
  const admission=read(join(home,'admission.json'));
  const old=admission.versions.find(v=>v.side==='old');
  const ledger=join(home,'pilot/class.json');
  const prior=join(root,'experiments/b24-coverage/results.json');
  assert.equal(digest(prior),'a7792c8a16ccacad9122834dcb52c1d359d98d7567e8bafc18e804f851f53c21');
  for(const record of read(ledger).records){
    const version='attempt-'+record.round,folder=join(home,'pilot',version);
    const row=runs.find(r=>r.name===version),answer=join(folder,'answer.json');
    assert.equal(digest(answer),versions.find(v=>v.id===version).answer);
    const request={projectId:'B24',ticketId:version,version:digest(answer),
      scenarioHash:row.scenario,inputHash:row.input,scriptHash:row.script,contractHash:admission.judge,
      patchHash:hash(JSON.stringify(read(answer).edits)),artifactRef:digest(answer),evidence:evidence(row)};
    const ref=journal.submit(request);
    assert.deepEqual(journal.submit(request),ref);
    await drain();
    const msg=journal.offer(ref);
    assert.equal(msg.message,read(join(root,row.receipt)).repairCoverage.message);
    assert.equal(msg.hints.length,1);
    const [hintId]=msg.hints.map(h=>h.hintId);
    journal.deliver(ref,'returned',msg.responseHash,[hintId]);
    journal.followup(ref,{modified:null,attribution:'unknown',hintIds:[hintId]});
    const verificationId=journal.verify(ref,{baseline:{dir:join(home,old.session),sha:old.sha},
      session:{dir:join(folder,record.repair.session),sha:record.repair.sha},
      targetIdentity:'pass',exited:'pass',evidenceRef:digest(ledger)});
    const proof=read(prior);
    assert.equal(record.repair.retained,3);
    assert.equal(proof.bound.find(v=>v.id===version).retained,3);
    assert(proof.observe.find(v=>v.id===version).details.every(r=>r.sameHandler&&!r.touchRemoved));
    journal.assess(ref,{hintId,verificationId,scope:'submitted',truth:'confirmed',relevance:'actionable',
      evidenceRef:digest(prior)});
    const u=record.cost.usage;
    journal.work(ref,{workId:id('agent',version),stage:'agent',meter:'ticket',reads:record.sealed.reads,
      elapsedMs:record.cost.ms,attribution:'unrelated',evidenceRef:digest(ledger),
      usage:{input:u.input_tokens,cached:u.cached_input_tokens,output:u.output_tokens,reasoning:u.reasoning_output_tokens}});
    journal.close(ref,'delivered');
  }
  await drain();

  const homeU=join(root,'runs/conditional/U32'),gate=join(homeU,'admission.json'),u=read(gate);
  const receipt=v=>({dir:dirname(join(homeU,'private',v.file)),sha:v.sha});
  const contractHash=read(join(receipt(u.old).dir,'session.json')).project.scenarioHash;
  const request=name=>{
    const row=runs.find(r=>r.name==='control-'+name);
    return {projectId:'U32',ticketId:'release-history',version:row.script,contractHash,
      inputHash:row.input,scriptHash:row.script,scenarioHash:row.scenario,evidence:evidence(row)};
  };
  const first=journal.submit({...request('original'),basis:'pre-capture'});
  await drain();
  const oldOffer=journal.offer(first);
  assert.match(oldOffer.message,/原版预采/);
  assert.equal(oldOffer.hints.length,1);
  journal.deliver(first,'returned',oldOffer.responseHash,oldOffer.hints.map(h=>h.hintId));
  journal.assess(first,{scope:'original',hintId:oldOffer.hints[0].hintId,truth:'confirmed',
    relevance:'unknown',evidenceRef:digest(join(root,'experiments/exit-discovery/results.json'))});
  await drain();
  const last=journal.submit(request('fixed'));
  const v=journal.verify(last,{baseline:receipt(u.old),session:receipt(u.fixed),
    targetIdentity:'pass',exited:'pass',evidenceRef:digest(gate)});
  await drain();
  assert.equal(journal.offer(first),null);
  const fixed=journal.offer(last);
  assert.deepEqual(fixed.hints,[]);
  journal.deliver(last,'returned',fixed.responseHash,[]);
  journal.close(last,'delivered');
  await drain();
  const data=readBack(),stats=reportJournal(data);
  assert.deepEqual(Object.values(data.issues),Array(Object.keys(data.issues).length).fill(0));
  assert(Object.values(data.counts).every(n=>n>0));
  assert.equal(stats.formal,5);
  assert.equal(stats.observations,7);
  assert.equal(data.events.filter(e=>e.type==='verification'&&e.verdict==='retained').length,3);
  assert(data.events.some(e=>e.type==='verification'&&e.verificationId===v&&e.verdict==='released'));
  assert(data.events.some(e=>e.type==='followup'&&e.attribution==='temporal-only'&&e.modified));
  assert(!data.events.some(e=>e.attribution==='explicit'||e.state==='context-ack'));
  assert(stats.groups.every(g=>g.rescue.recovered===0&&g.contextAcks===0));
  assert.equal(readJournal(directory,'natural').events.length,0);
  checkTypes(data.events);
  const validation={health:journal.health(),stats,natural:0,typed:data.events.length};
  save(join(out,'observations.json'),validation);
  journal.stop();
  return {events:data.counts,registered:validation.typed,natural:0,health:validation.health};
}
