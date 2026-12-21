import assert from 'node:assert/strict';
import {join,basename} from 'node:path';
import {prepare,runSession,project,policy} from '../../toolbox/run.mjs';
import {digest,ms,save} from '../../toolbox/lib.mjs';
import {verifySession} from '../../toolbox/review.mjs';
import {inspectPaths,reconcile} from '../holder-v2/paths.mjs';
import {choice} from '../oss-three/run.mjs';
import {budget,question} from './lib.mjs';

export async function run({q,kind,parent,spec}){
  const start=performance.now();
  const app=await prepare(project(join(question(q),'public/project.json')),false);
  const s=app.scenario;
  assert(!s.subject && s.peer);
  let observed,checkMs,catalog;
  const hooks={...s};
  if(kind==='trace'||kind==='check')hooks.subject=choice(spec);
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
    return s.action(page,n);
  };
  app.scenario=hooks;
  const {dir,report:r}=await runSession(app,kind==='check'?'baseline':'heap',parent,budget.chrome);
  const receipt={kind,session:basename(dir),sha:digest(join(dir,'session.json')),elapsedMs:ms(start),checkMs,
    catalog,strict:false,ok:false,status:r.status,stage:r.stage,reason:r.error,consoleErrors:r.consoleErrors};
  if(r.status==='completed'){
    verifySession(dir);
    assert.equal(r.peer,'checked');
    if(observed)receipt.checks=reconcile(observed,r.facts);
    receipt.ok=receipt.strict=true;
  }
  save(join(parent,'outcome.json'),receipt);
  return {dir,r,receipt};
}
