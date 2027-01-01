#!/usr/bin/env node
// Replay only a trusted local UI scenario. Never consult a study's private judge.
import assert from 'node:assert/strict';
import {cpSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,relative,resolve,sep} from 'node:path';
import {digest,files,inside,ms,parse,read,root,save} from '../toolbox/lib.mjs';
import {policy,prepare,project,runSession} from '../toolbox/run.mjs';
import {compare,verifySession,repairReview} from '../toolbox/review.mjs';
import {change} from '../experiments/agent-blind/repair.mjs';
import {sources,text} from '../experiments/agent-blind/study.mjs';
import {install} from '../experiments/operation-identity/observe.mjs';
import {hash} from '../src/config.mjs';
import {recordTrial} from '../toolbox/natural/client.mjs';

export function trialProject(p,edits,dir) {
  const base=p.app.root,copy=join(dir,'app');
  assert(!resolve(copy).startsWith(resolve(base)+sep));
  const allowed=new Set(sources(base));
  const updates=new Map();
  for(const e of edits){
    const file=inside(base,e.file);
    assert(allowed.has(e.file)&&!/^demo\./.test(e.file)&&!Object.values(p.app).includes(file),'Not library source');
    updates.set(e.file,change(updates.get(e.file)??text(file),e));
  }
  files(base); // Reject non-regular inputs before copying.
  cpSync(base,copy,{recursive:true,force:false,errorOnExist:true});
  for(const [file,body] of updates)writeFileSync(inside(copy,file),body);
  const app={root:copy};
  for(const k of ['entry','html','style'])if(p.app[k])app[k]=inside(copy,relative(base,p.app[k]));
  return {...p,app,revision:null};
}

// Runs in Chromium. A UI witness is independent of the service path. Reading a
// changing form value can also disambiguate otherwise identical fresh controls.
export function bindAction({selection,anchor,peerAnchor}) {
  const observer=globalThis.__mlOperation;
  const states=[],peerStates=[];
  function element(a){
    const matches=document.querySelectorAll(a.selector);
    if(a.index===undefined&&matches.length!==1||!matches[a.index??0])throw Error('ambiguous-action');
    return matches[a.index??0];
  }
  function check(v,a){
    if(!a)return 'unknown';
    for(const k of a.field){
      if(!v||!['function','object'].includes(typeof v))return 'unknown';
      const d=Object.getOwnPropertyDescriptor(v,k);
      if(!d||!('value' in d))return 'unknown';
      v=d.value;
    }
    const el=element(a);
    const expected=a.read==='node'?el:el[a.read];
    if(a.read!=='node'&&(typeof expected!=='string'||!expected.trim()))return 'unknown';
    return expected===v?'match':'mismatch';
  }
  globalThis.__mlPick=role=>{
    if(role==='opened'&&anchor?.filter){
      const value=element(anchor)[anchor.read];
      if(typeof value!=='string'||!value.trim())throw Error('empty-action');
      selection.where[anchor.filter]=value;
    }
    const v=observer.pick(role);
    if(role==='opened')states.push(check(v,anchor));
    else peerStates.push(check(v,peerAnchor));
    return v;
  };
  globalThis.__mlMatches=()=>({target:states,peer:peerStates});
}

export function validateSelection({selection,anchor,peerAnchor}){
  assert(Array.isArray(selection?.opened)&&Array.isArray(selection.peer)&&!selection.also,'One target and one peer required');
  for(const a of [anchor,peerAnchor]){
    if(!a)continue;
    assert(typeof a.selector==='string'&&a.selector&&['node','value','textContent'].includes(a.read));
    if(a.index!==undefined)assert(Number.isInteger(a.index)&&a.index>=0);
    assert(Array.isArray(a.field)&&a.field.length<=16&&a.field.every(k=>typeof k==='string'&&k.length));
    if(a.filter){
      assert(a===anchor&&a.read!=='node'&&/^[\w$]+$/.test(a.filter)&&a.filter!=='__proto__');
      assert(!Object.hasOwn(selection.where??{},a.filter),'Action filter conflicts with a declared condition');
      assert.deepEqual(a.field,[...selection.witness??[],a.filter]);
    }
  }
}

export async function attach(page,request){
  // Pass the same in-page selection to both functions. The action filter
  // changes at every visit, including visits where the control is reused.
  const spec=await page.evaluateHandle(value=>value,request);
  try{
    const handle=await spec.getProperty('selection');
    try{await page.evaluate(install,handle);}finally{await handle.dispose();}
    await page.evaluate(bindAction,spec);
  }finally{await spec.dispose();}
}

function observed(scenario,request,rounds) {
  assert(!scenario.subject&&scenario.peer,'Use a public scenario without a predefined subject');
  return {...scenario,
    async setup(page){
      await scenario.setup(page);
      await attach(page,request);
    },
    async action(page,n){
      if(n<=policy.cycles)await page.evaluate(()=>globalThis.__mlOperation.before());
      return scenario.action(page,n);
    },
    subject:role=>globalThis.__mlPick(role),
    async back(page,n){
      const result=await scenario.back(page,n);
      if(n<=policy.cycles)rounds.push(await page.evaluate(()=>globalThis.__mlOperation.after()));
      return result;
    }
  };
}

function matches(states){
  return states.includes('mismatch')?'mismatch':states.length&&states.every(s=>s==='match')?'match':'unknown';
}
export function describe(r,rounds,witness){
  const targets=r.facts.filter(f=>f.role==='retired');
  const paths=targets.map(f=>{
    const p=r.heap?.paths[f.slot]??{status:'not-captured'};
    return {phase:f.phase,alive:f.alive,status:p.status,
      path:p.path?.map(n=>[n.id,n.name,n.to?.type,n.to?.name])};
  });
  const exit=rounds.length===policy.cycles+1&&rounds.every(t=>t.exit==='left-scope'&&t.newInScope===1);
  return {target:matches(witness.target),peer:matches(witness.peer),exit,
    retained:targets.filter(f=>f.alive).length,peerBehavior:r.peer,reopen:r.reopen,paths};
}

export function verdict(before,after,comparison){
  const runs=[before,after].filter(Boolean);
  const gaps=[];
  if(runs.some(r=>r.target!=='match'))gaps.push('check-action-target');
  if(runs.some(r=>r.peer!=='match'))gaps.push('check-active-peer');
  if(runs.some(r=>!r.exit))gaps.push('check-exit-scope');
  if(before.retained!==policy.cycles)gaps.push('recheck-baseline');
  const path=before.paths.every(p=>p.status==='observed-path'&&p.path?.length);
  if(!path)gaps.push('missing-retaining-path');
  const diagnosis=gaps.length?'unconfirmed':'path-to-declared-target';
  if(!after)gaps.push('no-patch');
  else gaps.push(...comparison.reasons);
  if(after?.retained>0)gaps.push('inspect-residual-paths');
  const repair=!after?'untested':after.retained>0?'retained':
    comparison.reasons.length||runs.some(r=>!r.exit)?'unconfirmed':'released-for-selection';
  const next=gaps[0]==='release-not-confirmed'?'inspect-residual-paths':gaps[0]??'check-source-and-overall-objective';
  return {diagnosis,repair,gaps,next};
}

export async function verify({config,output,selection,anchor,peerAnchor,edits=[],chrome,level=3}){
  assert([2,3].includes(level),'Expected 2 (weak) or 3 (heap)');
  const started=performance.now(),trialStart=new Date().toISOString(),dir=resolve(output),p=project(config);
  assert(p.app&&Array.isArray(edits)&&!dir.startsWith(p.app.root+sep));
  validateSelection({selection,anchor,peerAnchor});
  const request={selection:{where:{},...selection},anchor,peerAnchor};
  if(anchor?.filter)request.selection.where={...selection.where,[anchor.filter]:null};
  mkdirSync(dir);
  save(join(dir,'request.json'),{...request,edits});
  const sessions=[];
  async function collect(app){
    const prepared=await prepare(app,false),rounds=[];
    const scenario=observed(prepared.scenario,request,rounds);
    let witness;
    prepared.scenario={...scenario,async assertBaseline(page){
      const result=await scenario.assertBaseline(page);
      witness=await page.evaluate(()=>globalThis.__mlMatches());
      return result;
    }};
    const {dir:session,report}=await runSession(prepared,level===2?'baseline':'heap',dir,chrome);
    sessions.push({file:relative(dir,session),sha:digest(join(session,'session.json')),stage:report.stage});
    assert.equal(report.status,'completed',report.error??report.stage);
    const r=verifySession(session);
    const summary=describe(r,rounds,witness);
    return {r,summary,rounds,witness,coverage:repairReview(r,{identity:summary,after:app!==p,sourceRoot:app.app.root})};
  }
  let before,after,comparison,decision;
  try{
    before=await collect(p);
    if(edits.length){
      after=await collect(trialProject(p,edits,dir));
      comparison=compare(before.r,after.r);
    }
    decision=verdict(before.summary,after?.summary,comparison);
    if(level===2){
      decision.diagnosis='not-captured';
      decision.gaps=decision.gaps.filter(g=>g!=='missing-retaining-path');
      decision.next=decision.gaps[0]??'check-source-and-overall-objective';
    }
  }catch(e){
    const reason=e.message.match(/ambiguous-[a-z]+|empty-action|missing-subject|preexisting-subject|reused-subject|companion-replaced|selector-accessor|invalid-[a-z]+|Edit not unique or unmatched|Not library source/)?.[0]??'incomplete-run';
    decision={diagnosis:'unconfirmed',repair:'unconfirmed',gaps:[reason],next:reason};
    save(join(dir,'failure.json'),{error:e.message});
  }
  const result={...decision,level,before:before?.summary,after:after?.summary,sessions,elapsedMs:ms(started),
    coverage:{before:before?.coverage,after:after?.coverage}};
  save(join(dir,'observations.json'),[before,after].map(v=>v&&({rounds:v.rounds,witness:v.witness})));
  save(join(dir,'result.json'),result);
  if(edits.length){
    try{
      recordTrial({project:after?.r.project??{id:p.id,scenarioHash:before?.r.project.scenarioHash},
        patchHash:hash(JSON.stringify(edits)),started:trialStart,trialMs:result.elapsedMs,
        before:before&&{session:{dir:join(dir,sessions[0].file),sha:sessions[0].sha},
          identity:before.summary,coverage:before.coverage},
        session:after&&{dir:join(dir,sessions[1].file),sha:sessions[1].sha},
        identity:after?.summary,coverage:after?.coverage});
    }catch{/* A recording failure must never change a trial result. */}
  }
  return result;
}

if(process.argv[1]===import.meta.filename){
  const {config,output,level='2'}=parse(process.argv.slice(2),['config','output','level']);
  const params=JSON.parse(readFileSync(0,'utf8').replace(/^\uFEFF/,''));
  const chrome=read(join(root,'experiments/refutation/budget.json')).chrome;
  const {before,after,...result}=await verify({...params,config,output,chrome,level:Number(level)});
  const brief=v=>v&&(({paths,...rest})=>rest)(v);
  console.log(JSON.stringify({...result,before:brief(before),after:brief(after)}));
  if(result.gaps.length)process.exitCode=2;
}
