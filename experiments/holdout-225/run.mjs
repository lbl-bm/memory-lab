import assert from 'node:assert/strict';
import {join,basename} from 'node:path';
import {prepare,runSession,project,policy} from '../../toolbox/run.mjs';
import {digest,ms,save} from '../../toolbox/lib.mjs';
import {verifySession} from '../../toolbox/review.mjs';
import {inspectPaths,reconcile,planPaths} from '../holder-v2/paths.mjs';
import {installPair,relatedOutput} from '../joint/observe.mjs';
import {choice} from '../oss-three/run.mjs';
import {budget,question,operation as scopedStudy} from './lib.mjs';
import {install} from '../operation-identity/observe.mjs';

export async function run({q,kind,parent,spec}){
  const config=join(question(q),'public/project.json');
  return capture({config,kind,parent,spec,chrome:budget.chrome},scopedStudy);
}

export async function runLocal(options){
  assert(['trace','check'].includes(options.kind));
  return capture(options,true);
}

async function capture({config,kind,parent,spec,chrome},useScope){
  const start=performance.now();
  const app=await prepare(project(config),false);
  const s=app.scenario;
  assert(!s.subject && s.peer);
  let observed,checkMs,catalog,pair;
  const hooks={...s};
  const scoped=useScope&&(kind==='trace'||kind==='check');
  const paired=scoped&&spec.also!==undefined;
  const operation=scoped?[]:undefined;
  if(scoped){
    assert(Array.isArray(spec.opened)&&(!spec.paths||Array.isArray(spec.paths)&&spec.paths.length<=8));
    if(paired)assert(Array.isArray(spec.also?.opened)&&!('also' in spec.also)&&!('paths' in spec.also));
    if(spec.link!==undefined)assert(paired&&Array.isArray(spec.link)&&spec.link.length>0&&spec.link.length<=16&&
      spec.link.every(k=>typeof k==='string'&&/^[\w$./-]{1,96}$/.test(k)&&! /^(?:__ml|__proto__$|constructor$|prototype$)/.test(k)));
    hooks.setup=async page=>{
      const result=await s.setup(page);
      if(paired)await installPair(page,spec);
      else await page.evaluate(install,spec);
      return result;
    };
    hooks.subject=role=>globalThis.__mlOperation.pick(role);
    hooks.joint=paired;
    hooks.back=async(page,n)=>{
      const result=await s.back(page,n);
      if(n<=policy.cycles){
        const state=await page.evaluate(()=>globalThis.__mlOperation.after());
        if(!paired)operation.push({round:n,...state});
      }
      return result;
    };
  }else if(kind==='trace'||kind==='check')hooks.subject=choice(spec);
  if(kind==='check')assert(spec.paths?.length);
  hooks.action=async(page,n)=>{
    if(n===policy.cycles+1){
      if(paired)pair=await page.evaluate(()=>globalThis.__mlOperation.finish());
      if(kind==='check'){
        const t=performance.now();
        const claims=planPaths(spec.paths);
        const h=await page.evaluateHandle(names=>{
          const services=globalThis.lab.services();
          return Object.fromEntries(names.map(name=>[name,services.get(name)]));
        },claims.filter(c=>!c.problem).map(c=>c.anchor));
        try {observed=await page.evaluate(inspectPaths,{anchors:h,claims});}
        finally {await h.dispose();}
        checkMs=ms(t);
      }
      if(kind==='mem')catalog=await page.evaluate(()=>[...globalThis.lab.services().keys()].sort());
    }
    if(scoped&&n<=policy.cycles)await page.evaluate(()=>globalThis.__mlOperation.before());
    return s.action(page,n);
  };
  app.scenario=hooks;
  const {dir,report:r}=await runSession(app,kind==='check'?'baseline':'heap',parent,chrome);
  const receipt={kind,session:basename(dir),sha:digest(join(dir,'session.json')),elapsedMs:ms(start),checkMs,
    catalog,operation,strict:false,ok:false,status:r.status,stage:r.stage,reason:r.error,consoleErrors:r.consoleErrors};
  if(r.status==='completed'){
    verifySession(dir);
    assert.equal(r.peer,'checked');
    if(pair){
      Object.assign(receipt,pair.members[0],{links:pair.links,also:relatedOutput(pair.members[1],r,observed)});
    }
    if(observed)receipt.checks=r.facts.length?reconcile(observed,r.facts):[];
    receipt.ok=receipt.strict=true;
  }
  save(join(parent,'outcome.json'),receipt);
  return {dir,r,receipt};
}
