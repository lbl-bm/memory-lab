import assert from 'node:assert/strict';
import {join,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {hash} from '../../src/config.mjs';
import {read,save,digest,ms,directory} from '../../toolbox/lib.mjs';
import {prepare,runSession,policy} from '../../toolbox/run.mjs';
import {verifySession,summary} from '../../toolbox/review.mjs';
import {inspectPaths,reconcile} from '../holder-v2/paths.mjs';
import {budget,base,fixtures} from './lib.mjs';

export function validate(a) {
  const step=s=>typeof s==='string'&&/^(?:[\w$.-]{1,96}|@(?:values|keys|set):\d{1,4}|@get:[\w.-]{1,96})$/.test(s)
    && !/^(?:__|prototype$|constructor$)/.test(s);
  for(const p of [a.opened,a.peer??a.opened]) assert(Array.isArray(p)&&p.length>=2&&p.length<=16&&p.every(step));
  for(const p of a.paths??[]) assert(Array.isArray(p)&&p.length>=2&&p.length<=17&&p.every(s=>
    step(s)&&!/^@(values|keys|set):/.test(s)||['@values','@items','@set','@keys','@props','@base'].includes(s)));
  assert((a.paths?.length??0)<=8);
}
function pick(path){
  let value=globalThis.lab.services().get(path[0]);
  for(const step of path.slice(1)){
    if(value==null) break;
    if(step[0]!=='@') value=value[step];
    else {
      const [kind,index]=step.split(':');
      if(kind==='@get')value=Map.prototype.get.call(value,index);
      else {
        const fn=kind==='@set'?Set.prototype.values:kind==='@keys'?Map.prototype.keys:Map.prototype.values;
        let i=0,chosen;
        for(const child of fn.call(value)) {
          if(i++===Number(index)){chosen=child;break;}
        }
        value=chosen;
      }
    }
  }
  if(!value||!['object','function'].includes(typeof value))throw Error('unresolved-selection');
  return value;
}
export function choice(spec) {
  validate(spec);
  return Function('role','return ('+pick.toString()+')(role==="opened"?'+JSON.stringify(spec.opened)+':'+
    JSON.stringify(spec.peer??spec.opened)+')');
}

export async function run({arm='before',kind,parent,spec}) {
  const start=performance.now();
  const {serve}=await import(pathToFileURL(join(base,'serve.mjs')));
  const host=await serve(arm);
  try {
    const p={scenario:join(fixtures,'public/scenario.mjs'),id:'workbench',revision:host.hash,url:host.url};
    const app=await prepare(p,false),s=app.scenario;
    const hooks={...s},errors=[];
    let closing=false,catalog,observed,checkMs;
    hooks.setup=async page=>{
      const context=page.context(),close=context.close.bind(context);
      context.close=(...args)=>{closing=true;return close(...args);};
      page.on('console',m=>{
        if(m.type()==='error')errors.push({closing,hash:hash(m.text()),shutdown:m.text().includes('join.stopExtensionHosts')});
      });
      await s.setup(page);
    };
    if(kind==='judge') {
      const {gradeHooks}=await import('./judge.mjs');
      Object.assign(hooks,gradeHooks(s));
    } else if(kind==='trace'||kind==='check'){
      hooks.subject=choice(spec);
      if(kind==='check')assert(spec.paths?.length);
    }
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
    const mode=['trace','mem'].includes(kind)?'heap':'baseline';
    const {dir,report:r}=await runSession(app,mode,parent,budget.chrome);
    const receipt={kind,arm,session:basename(dir),elapsedMs:ms(start),checkMs,errors,missing:host.missing.length,
      hash:host.hash,sha:digest(join(dir,'session.json')),status:r.status,stage:r.stage,
      consoleErrors:r.consoleErrors,blocked:r.blocked,pageErrors:r.pageErrors,clean:r.temporaryProfileRemoved,
      strict:false,ok:false};
    if(r.status==='completed') {
      try {verifySession(dir);receipt.strict=true;}catch(e) {receipt.strictReason=e.message.slice(0,110);}
      receipt.ok=!!(r.sandbox && r.temporaryProfileRemoved && !host.missing.length &&
        !r.blocked && !r.pageErrors && r.peer==='checked' && r.reopen==='checked' &&
        r.consoleErrors===errors.length && errors.every(x=>x.closing && x.shutdown) &&
        (receipt.strict || (errors.length===1 && receipt.strictReason.includes('1 !== 0'))));
      receipt.summary=summary(r);
      if(observed)receipt.checks=reconcile(observed,r.facts);
      if(catalog)receipt.catalog=catalog;
    } else receipt.reason=r.error;
    save(join(parent,'outcome.json'),receipt);
    return {dir,r,receipt};
  } finally {await host.close();}
}

if(process.argv[1]===import.meta.filename){
  for(const token of process.argv.slice(2)){
    const [kind,arm='before']=token.split('/');
    const parent=directory(join(base,'runs'),kind+'-');
    const {receipt:x}=await run({arm,kind,parent});
    console.log(basename(parent),x.stage,x.status,'behavior',x.ok,'strict',x.strict,'late',x.errors.length,
      'time',x.elapsedMs,'ms',x.reason??'',x.catalog?.length,x.summary?.retained);
    if(!x.ok)process.exitCode=1;
  }
}
