import test from 'node:test';
import assert from 'node:assert/strict';
import {join,resolve,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {appendFileSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {artifactHashes,digest,save} from '../toolbox/lib.mjs';
import {policy} from '../toolbox/run.mjs';
import {createRepairJournal,id,recordTrial} from '../toolbox/natural/client.mjs';
import {readJournal} from '../toolbox/natural/read.mjs';
import {reportJournal} from '../toolbox/natural/report.mjs';
import {checkTypes} from '../experiments/exit-regression/types.mjs';

function fixture(t,options={}){
  const dir=mkdtempSync(join(tmpdir(),'ml-observation-'));
  const journal=createRepairJournal({source:'test',directory:dir,...options});
  t.after(()=>{
    journal.stop();
    assert(resolve(dir).startsWith(resolve(tmpdir())+sep+'ml-observation-'));
    rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:50});
  });
  return {dir,journal,read:()=>readJournal(dir,'test')};
}
// Contract-shaped synthetic receipts for fault tests only. No production data.
function sample(dir,revision,retained,scenario='business',lifetime){
  const folder=mkdtempSync(join(dir,'receipt-'));
  const project={id:'catalog',revision,scenarioHash:id(scenario),scriptHash:id('script',revision),inputHash:id('input',revision)};
  const facts=['companion','warmup','retired','retired','retired'].map((role,slot)=>({
    role,slot,label:String(slot),phase:slot<2?role:'return-'+(slot-1),ended:slot!==0,alive:!slot||retained}));
  const report={format:'memory-lab-session/1',status:'completed',stage:'complete',policy,
    tool:{digest:id('version')},mode:'baseline',chrome:'test',profile:folder,isolate:id(folder),
    project,lifetime,sandbox:true,temporaryProfileRemoved:true,browserMs:10,elapsedMs:11,evidenceMs:10,
    pageErrors:0,consoleErrors:0,blocked:0,
    samples:['warmup','return-1','return-2','return-3','followup'].map((phase,i)=>({phase,cycle:Math.min(i,3),forcedGC:true})),
    peer:'checked',reopen:'checked',behavior:[...Array(5).fill(['action','back','peer']).flat(),'peer'],
    baselineHash:id('state'),shots:[],dom:[],facts};
  save(join(folder,'session.json'),report);
  save(join(folder,'checksums.json'),artifactHashes(folder));
  return {project,receipt:{dir:folder,sha:digest(join(folder,'session.json'))}};
}
function request(dir,revision='v1',retained=true){
  const {project,receipt}=sample(dir,revision,retained);
  return {...project,version:revision,projectId:project.id,ticketId:'ticket',
    contractHash:id('independent'),patchHash:id('patch',revision),evidence:receipt};
}
function judge(dir,revision,retained){
  return {baseline:sample(dir,'original',true,'independent').receipt,
    session:sample(dir,revision,retained,'independent').receipt,
    targetIdentity:'pass',exited:'pass',evidenceRef:id('contract-receipt',revision)};
}
async function drain(journal){
  assert(await journal.drain());
  assert.equal(journal.health().errors,0);
}
test('formal revisions preserve explicit causality only with receipt, independent target and final release',async t=>{
  const {dir,journal:j,read}=fixture(t);
  const value=request(dir),ref=j.submit(value);
  assert.equal(j.health().written,0);
  assert.equal(j.submit(value),ref);
  const verificationId=j.verify(ref,judge(dir,'v1',true));
  await drain(j);
  const offer=j.offer(ref);
  assert.equal(offer.hints.length,1);
  const hintIds=offer.hints.map(h=>h.hintId);
  j.deliver(ref,'returned',offer.responseHash,hintIds);
  j.assess(ref,{verificationId,hintId:hintIds[0],truth:'confirmed',relevance:'actionable',evidenceRef:id('judge')});
  await drain(j);
  assert.equal(reportJournal(read()).groups[0].rescue.eligible,0);
  j.deliver(ref,'context-ack',offer.responseHash,hintIds);
  await drain(j);
  const next=j.submit(request(dir,'v2',false));
  assert.equal(j.offer(ref),null);
  j.verify(next,judge(dir,'v2',false));
  j.followup(ref,{attribution:'explicit',hintIds,modified:true,nextSubmissionId:next.submissionId});
  await drain(j);
  j.close(next,'delivered');
  await drain(j);
  assert.equal(reportJournal(read()).groups[0].rescue.recovered,0);
  j.followup(ref,{attribution:'explicit',hintIds,modified:true,nextSubmissionId:next.submissionId,evidenceRef:id('reply')});
  await drain(j);
  const log=read(),stats=reportJournal(log);
  assert.equal(stats.formal,2);
  assert.equal(stats.groups[0].first.retained,1);
  assert.equal(stats.groups[0].rescue.recovered,1);
  assert(!Object.values(log.issues).some(Boolean));
  assert.equal(readJournal(dir).events.length,0);
  checkTypes(log.events);
});
test('pre-capture, invalid receipt, wrong build, reused judgment and wrong target cannot prove repair',async t=>{
  const {dir,journal:j,read}=fixture(t);
  const value=request(dir);
  const before=j.submit({...value,ticketId:'pre',basis:'pre-capture',scriptHash:id('new')});
  const bad=j.submit({...value,ticketId:'mismatch',scriptHash:id('changed')});
  const corrupt=j.submit({...value,ticketId:'bad',evidence:{...value.evidence,sha:id('different')}});
  const missing=j.submit({...value,ticketId:'none',evidence:null});
  const post=j.submit(value);
  j.verify(post,{...judge(dir,'v1',false),targetIdentity:'fail'});
  j.verify(post,{...judge(dir,'v1',false),session:value.evidence});
  j.verify(post,judge(dir,'different',false));
  await drain(j);
  const {events}=read(),check=r=>events.find(e=>e.type==='check'&&e.checkId===r.checkId);
  assert.match(check(before).message,/原版预采/);
  assert.equal(check(before).basis,'pre-capture');
  assert.equal(check(bad).state,'no-evidence');
  assert.equal(check(missing).trigger,null);
  assert.equal(check(corrupt).state,'failed');
  assert.equal(events.filter(e=>e.type==='verification').length,3);
  assert(!events.some(e=>e.verdict==='released'));
  assert.equal(j.offer(missing),null);
  assert.equal(reportJournal(read()).groups[0].first.released,0);
});
test('late responses never count as received, aborted submissions keep unknown attribution',async t=>{
  const {dir,journal:j,read}=fixture(t);
  const a=j.submit(request(dir)),b=j.submit(request(dir,'next',false));
  await drain(j);
  assert.equal(j.offer(a),null);
  assert(j.offer(b));
  j.deliver(a,'context-ack',id('late'),[]);
  j.close(b,'interrupted');
  await drain(j);
  assert(read().events.some(e=>e.type==='delivery'&&e.state==='late'));
  assert.equal(reportJournal(read()).groups[0].contextAcks,0);
  assert(read().events.some(e=>e.type==='followup'&&e.attribution==='temporal-only'));
  assert(!read().events.some(e=>e.attribution==='explicit'));
});
test('false alarm work is counted once and missing token measurements stay missing',async t=>{
  const {dir,journal:j,read}=fixture(t);
  const ref=j.submit(request(dir));
  await drain(j);
  const offer=j.offer(ref),[hint]=offer.hints,hintIds=[hint.hintId];
  j.deliver(ref,'context-ack',offer.responseHash,hintIds);
  j.assess(ref,{hintId:hint.hintId,truth:'refuted',error:'legal-retention',evidenceRef:id('contract')});
  const data={workId:id('work'),stage:'agent',roundId:id('r'),hintIds,checkId:ref.checkId,
    started:new Date().toISOString(),elapsedMs:110,blockingMs:22,reads:2,trials:1,edits:0,
    attribution:'direct',evidenceRef:id('review'),usage:{input:100,cached:82,output:20,reasoning:6},
    rawPatch:'private-secret-do-not-save'};
  j.work(ref,data);j.work(ref,data);
  j.work(ref,{...data,workId:id('second'),attribution:'mixed',usage:null});
  j.work(ref,{...data,workId:id('third'),evidenceRef:null,usage:null});
  j.close(ref,'delivered');
  await drain(j);
  const result=read(),summary=reportJournal(result).groups[0],cost=summary.falseAlarmCost;
  assert.equal(summary.acknowledged.refuted,1);
  assert.equal(cost.direct.items,1);
  assert.equal(cost.direct.totals.input,100);
  assert.equal(cost.direct.totals.output,20);
  assert.equal(cost.includingMixed.items,2);
  assert.equal(cost.includingMixed.known.input,1);
  assert.equal(cost.includingMixed.unionMs,110);
  assert.equal(cost.includingMixed.rounds,1);
  assert.equal(cost.unknown.items,1);
  const first=result.events.find(e=>e.type==='assessment');
  j.assess(ref,{hintId:hint.hintId,truth:'confirmed',supersedes:first.eventId,evidenceRef:id('correction')});
  await drain(j);
  assert.equal(reportJournal(read()).groups[0].acknowledged.confirmed,1);
  const text=JSON.stringify(read().events);
  assert(!text.includes('private-secret-do-not-save')&&!text.includes(dir)&&!text.includes('rawPatch'));
});
test('a full or disabled queue and a serialization failure never interrupt a caller',async t=>{
  const {dir,journal:j}=fixture(t,{capacity:1});
  const item=request(dir);
  assert(j.submit(item));
  assert.equal(j.submit({...item,version:'other'}),null);
  assert.equal(j.health().dropped,1);
  assert.equal(j.health().written,0);
  await drain(j);
  const circular={};circular.cycle=circular;
  assert.equal(j.work(j.submit(item),circular),false);
  assert.equal(j.health().errors,1);
  const disabled=createRepairJournal({enabled:false,source:'test',directory:dir});
  assert.equal(disabled.submit(item),null);
  assert.equal(disabled.health().accepted,0);
  disabled.stop();
});
test('unwritable destination and worker deadline are reported out of band',async t=>{
  const {dir}=fixture(t);
  const file=join(dir,'regular-file');
  writeFileSync(file,'unchanged');
  for(const options of [{directory:file},{directory:dir,timeoutMs:1}]){
    const j=createRepairJournal({...options,source:'test'});
    const ref=j.submit(request(dir));
    assert(ref);
    assert.equal(j.health().written,0);
    assert(await j.drain());
    assert(j.health().errors>0);
    j.stop();
  }
  assert.equal(readFileSync(file,'utf8'),'unchanged');
});
test('concurrent retries and a power-loss tail preserve earlier lines and flag orphans',async t=>{
  const {dir,journal:a,read}=fixture(t);
  const b=createRepairJournal({directory:dir,source:'test'});
  const value=request(dir);
  const first=a.submit(value);
  b.submit(value);
  await Promise.all([drain(a),drain(b)]);
  b.stop();
  const folder=join(dir,'test',first.projectId),names=readdirSync(folder);
  assert.equal(names.length,2);
  assert.equal(read().counts.submission,1);
  assert(read().issues.duplicates>=3);
  const f=join(folder,names[0]);
  const row=read().events.find(e=>e.type==='delivery')??read().events.find(e=>e.type==='work');
  appendFileSync(f,JSON.stringify({...row,eventId:id('orphan'),submissionId:id('unseen')})+'\n{"unfinished"');
  assert.equal(read().issues.orphan,1);
  assert.equal(read().issues.partial,1);
  assert.equal(read().counts.check,1);
  assert(readFileSync(f,'utf8').endsWith('{"unfinished"'));
});
test('an unsuccessful trial remains a trial without a positive judgment',async t=>{
  const {dir,journal:j,read}=fixture(t);
  const {project}=sample(dir,'v',true);
  recordTrial({project,patchHash:id('change'),trialMs:3},j);
  await drain(j);
  const log=read(),stats=reportJournal(log);
  assert.equal(stats.formal,0);
  assert.equal(stats.trials,1);
  assert.equal(log.counts.verification,0);
  assert.equal(log.events.find(e=>e.type==='check').state,'failed');
  assert.equal(log.events.find(e=>e.type==='work').trials,1);
  checkTypes(log.events);
});
test('an explicit retain contract is recorded independently as normal, never as a released repair',async t=>{
  const {dir,journal:j,read}=fixture(t);
  const contract={target:'retain'},ref=j.submit(request(dir));
  j.verify(ref,{baseline:sample(dir,'old',true,'independent',contract).receipt,
    session:sample(dir,'v1',true,'independent',contract).receipt,
    targetIdentity:'pass',exited:'pass',evidenceRef:id('allowed')});
  await drain(j);
  const log=read(),stats=reportJournal(log);
  assert.equal(log.events.find(e=>e.type==='verification').verdict,'normal');
  assert.equal(stats.groups[0].first.released,0);
  assert.equal(stats.groups[0].first.retained,0);
});
test('a conflicting revision invalidates the prior offer',async t=>{
  const {dir,journal:j}=fixture(t);
  const value=request(dir),ref=j.submit(value);
  await drain(j);
  assert(j.offer(ref));
  assert.equal(j.submit({...value,inputHash:id('different')}),null);
  assert.equal(j.offer(ref),null);
  assert.equal(j.health().errors,1);
});
test('a short-lived CLI producer exits without a drain and its queued event still reaches the journal',async t=>{
  const {dir,read}=fixture(t);
  const file=new URL('../toolbox/natural/client.mjs',import.meta.url).href;
  const js="import {createRepairJournal} from '"+file+"';"+
    "const journal=createRepairJournal({source:'test',directory:process.env.TEST_DIRECTORY});"+
    "journal.submit({projectId:'p',ticketId:'ticket',version:'one'});console.log(journal.health().written);";
  const result=spawnSync(process.execPath,['--input-type=module','-e',js],{encoding:'utf8',windowsHide:true,
    timeout:15000,env:{...process.env,TEST_DIRECTORY:dir}});
  assert.equal(result.status,0);
  assert.equal(result.stdout.trim(),'0');
  for(let n=0;n<100&&!read().counts.delivery;n++)await pause(100);
  const log=read();
  assert.equal(log.counts.submission,1);
  assert.equal(log.counts.delivery,1);
  assert.equal(log.events.find(e=>e.type==='check').state,'no-evidence');
});
