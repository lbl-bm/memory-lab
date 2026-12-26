import assert from 'node:assert/strict';
import {join,basename} from 'node:path';
import {prepare,runSession,project,policy} from '../../toolbox/run.mjs';
import {digest,ms,save} from '../../toolbox/lib.mjs';
import {verifySession} from '../../toolbox/review.mjs';
import {inspectPaths,reconcile} from '../holder-v2/paths.mjs';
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
  let observed,checkMs,catalog;
  const hooks={...s};
  const scoped=useScope&&(kind==='trace'||kind==='check');
  const operation=scoped?[]:undefined;
  if(scoped){
    assert(Array.isArray(spec.opened)&&(!spec.paths||Array.isArray(spec.paths)&&spec.paths.length<=8));
    for(const p of spec.paths??[])assert(Array.isArray(p)&&p.length>=2&&p.length<=17&&p.every(k=>
      typeof k==='string'&&!/^(?:__ml|__proto__$|constructor$|prototype$)/.test(k)&&
      /^(?:[\w$.-]{1,96}|@(?:items|values|keys|set|props|base|get:[\w.-]{1,96}))$/.test(k)));
    hooks.setup=async page=>{
      const result=await s.setup(page);
      await page.evaluate(install,spec);
      return result;
    };
    hooks.subject=role=>globalThis.__mlOperation.pick(role);
    hooks.back=async(page,n)=>{
      const result=await s.back(page,n);
      if(n<=policy.cycles)operation.push({round:n,...await page.evaluate(()=>globalThis.__mlOperation.after())});
      return result;
    };
  }else if(kind==='trace'||kind==='check')hooks.subject=choice(spec);
  if(kind==='check')assert(spec.paths?.length);
  hooks.action=async(page,n)=>{
    if(n===policy.cycles+1){
      if(kind==='check'){
        const t=performance.now();
        const claims=spec.paths.map(([anchor,...path],i)=>({id:'p'+(i+1),anchor,path}));
        const h=await page.evaluateHandle(names=>{
          const services=globalThis.lab.services();
          return Object.fromEntries(names.map(name=>[name,services.get(name)]));
        },claims.map(c=>c.anchor));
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
    if(observed)receipt.checks=reconcile(observed,r.facts);
    receipt.ok=receipt.strict=true;
  }
  save(join(parent,'outcome.json'),receipt);
  return {dir,r,receipt};
}
