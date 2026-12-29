// Independent, post-seal replay. Never add these observations to a locator's evidence.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {basename,join} from 'node:path';
import {members} from '../joint/binding.mjs';
import {digest,read,save} from '../../toolbox/lib.mjs';
import {policy,prepare,project,runSession} from '../../toolbox/run.mjs';
import {compare,verifySession} from '../../toolbox/review.mjs';
import {install} from './observe.mjs';

if(!['ownership','joint','ablation','refutation'].includes(process.env.MEMORY_LAB_STUDY))process.env.MEMORY_LAB_STUDY='operation-identity';
const {budget,question,ticket,verifyFreeze,joint}=await import('../holdout-225/lib.mjs');
verifyFreeze();
assert.equal(policy.mode,budget.mode);
const q=process.argv[2],dir=question(q),output=join(dir,'audit.json');
assert(!existsSync(output),'Audit already recorded');
const index=read(join(dir,'grade/index.json')),controls=read(join(dir,'admission.json'));
assert.equal(Object.keys(index).length,budget.arms.length*budget.repeats);
const declarations=new Map(),skipped=[];
for(const [alias,{id,sha}] of Object.entries(index)){
  const desk=ticket(id),answer=join(desk,'answer.json'),log=join(desk,'reads.jsonl');
  assert.equal(digest(answer),sha);
  assert.equal(digest(log),read(answer).log);
  const rows=readFileSync(log,'utf8').trim().split('\n').map(s=>JSON.parse(s));
  for(const op of ['check','trace']){
    const request=rows.find(row=>row.op===op);
    if(!request)continue;
    const folder=join(desk,op),file=join(folder,'outcome.json');
    const receipt=existsSync(file)?read(file):null;
    if(!receipt?.ok||!receipt.strict){skipped.push({alias,op,reason:'no-successful-receipt'});continue;}
    const selection=read(join(folder,'selection.json'));
    assert.deepEqual(selection,request.a);
    const session=join(folder,receipt.session);
    assert.equal(digest(join(session,'session.json')),receipt.sha);
    const source=verifySession(session);
    assert.equal(source.chrome,budget.chrome);
    assert.equal(source.project.scriptHash,controls.old.script);
    for(const {member,spec,specSha} of members(selection)){
      if(member&&!joint)continue;
      const item=member?receipt.also:receipt;
      if(joint&&(item?.reason||item?.operation?.length!==policy.cycles+1)){
        skipped.push({alias,op,member,reason:'incomplete-declaration'});
        continue;
      }
      if(!declarations.has(specSha))declarations.set(specSha,{spec,sources:[]});
      declarations.get(specSha).sources.push({alias,op,sha:receipt.sha,member:joint?member:undefined});
    }
  }
}

async function same(page,subject,role){
  const expected=await page.evaluateHandle(subject,role);
  try{
    return await page.evaluate(({role,expected})=>globalThis.__mlOperation.pick(role)===expected,{role,expected});
  }finally{await expected.dispose();}
}

function instrument(ui,spec,record){
  let reopen=false;
  return {...ui, // Keep the judge's subject for all toolbox weak observations.
    async setup(page){
      const result=await ui.setup(page);
      await page.evaluate(install,spec);
      return result;
    },
    async assertBaseline(page){
      const state=await ui.assertBaseline(page);
      if(!record.peer.length)record.peer.push(await same(page,ui.subject,'peer'));
      return state;
    },
    async action(page,n){
      reopen=n>policy.cycles;
      if(!reopen)await page.evaluate(()=>globalThis.__mlOperation.before());
      const result=await ui.action(page,n);
      if(!reopen)record.opened.push(await same(page,ui.subject,'opened'));
      return result;
    },
    async back(page,n){
      const result=await ui.back(page,n);
      if(!reopen)record.operation.push({round:n,...await page.evaluate(()=>globalThis.__mlOperation.after())});
      return result;
    },
    async peer(page){
      const result=await ui.peer(page);
      if(!reopen)record.peer.push(await same(page,ui.subject,'peer'));
      return result;
    }
  };
}

async function trial(side,spec,record){
  const control=join(dir,'private',controls[side].file);
  assert.equal(digest(control),controls[side].sha);
  const prior=read(control);
  const app=await prepare(project(join(dir,'private',side+'.json')),false);
  record.script=app.details.scriptHash;
  assert.equal(record.script,controls[side].script);
  assert.equal(app.details.scenarioHash,prior.project.scenarioHash);
  app.scenario=instrument(app.scenario,spec,record);
  const {dir:session,report:r}=await runSession(app,'baseline',join(dir,'audits'),budget.chrome);
  Object.assign(record,{session:basename(session),sha:digest(join(session,'session.json')),ms:r.elapsedMs,
    stage:r.stage,cleanup:r.temporaryProfileRemoved});
  if(r.status!=='completed'){
    record.error=r.error?.match(/(?:ambiguous|missing|reused|preexisting)-(?:peer|subject)|companion-replaced|selection-limit|unresolved-index|operation-order|Timeout/)?.[0]??'runtime-failure';
    return;
  }
  verifySession(session);
  record.alive=r.facts.filter(f=>f.role==='retired').map(f=>f.alive);
  record.peerAlive=r.facts.find(f=>f.role==='companion')?.alive;
  record.peerBehavior=r.peer;
  record.reopen=r.reopen;
  record.sameBusiness=r.baselineHash===prior.baselineHash&&JSON.stringify(r.behavior)===JSON.stringify(prior.behavior);
  record.same=record.opened.length===policy.cycles+1&&record.peer.length===policy.cycles+3&&
    record.opened.every(Boolean)&&record.peer.every(Boolean);
  return r;
}

const groups=[];
for(const [specSha,{spec,sources}] of declarations){
  const group={specSha,sources,reasons:[]},reports={};
  for(const side of ['old','fixed']){
    const record=group[side]={opened:[],peer:[],operation:[]};
    try{reports[side]=await trial(side,spec,record);}
    catch{record.error=record.script&&record.script!==controls[side].script?'script-mismatch':'preparation-or-review-failed';}
    if(!reports[side])group.reasons.push(side+'-inconclusive');
    else {
      if(!record.same)group.reasons.push(side+'-identity-mismatch');
      if(!record.sameBusiness)group.reasons.push(side+'-business-mismatch');
    }
  }
  if(reports.old&&reports.fixed){
    try{group.reasons.push(...(controls.negative?compare(reports.fixed,reports.old):compare(reports.old,reports.fixed)).reasons);}
    catch{group.reasons.push('incompatible-sessions');}
  }
  group.verified=!group.reasons.length;
  groups.push(group);
}
save(output,{q,chrome:budget.chrome,policy,scope:'independent post-seal replay only',groups,skipped});
console.log(q,'independent replays',groups.length,'verified',groups.filter(g=>g.verified).length,'skipped',skipped.length);
