#!/usr/bin/env node
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {parse,read,root,save} from '../toolbox/lib.mjs';

const scope='Trusted local scenarios only. Session completion and identity matches do not establish source ownership or causality. Leaving a selector does not prove collection. Missing paths are inconclusive.';
const options=['config','selection','mode','output'];
const selectors=['opened','peer','keysIn','peerKeysIn','witness','peerWitness'];
const filters=['where','peerWhere'];
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const path=x=>Array.isArray(x)&&x.length>0&&x.every(k=>typeof k==='string'&&k.length>0);

function selection(file,kind){
  const spec=read(file);
  assert(record(spec),'Expected a selection object');
  validate(spec,['also','link',...(kind==='check'?['paths']:[])]);
  if('also' in spec)validate(spec.also,[]);
  if('link' in spec)assert(spec.also&&path(spec.link),'Expected link and also');
  if(kind==='check')assert(Array.isArray(spec.paths)&&spec.paths.length>0&&spec.paths.length<=8&&
    spec.paths.some(p=>path(p)&&p.length>=2),'Expected 1 to 8 paths with a service and at least one step');
  return spec;
}

function validate(spec,extra){
  assert(record(spec),'Expected a selection object');
  const keys=[...selectors,...filters,...extra];
  for(const name of Object.keys(spec))assert(keys.includes(name),'Unknown selection field: '+name);
  for(const name of selectors){
    if(name==='opened'||name==='peer'||Object.hasOwn(spec,name))assert(path(spec[name]),'Expected '+name+' as a nonempty string array');
  }
  for(const name of filters)if(Object.hasOwn(spec,name))assert(record(spec[name]),'Expected '+name+' as an object');
}

export async function execute(args,run){
  if(args.length===1&&args[0]==='--help')return {
    usage:'node tools/ownership.mjs --config project.json --selection selection.json --mode trace|check --output <new-directory>',
    config:'memory-lab-project/1 with a trusted local scenario, lab.services(), peer and no predefined subject',
    selection:{required:['opened','peer'],optional:[...selectors.slice(2),...filters,'also','link'],
      also:'A second independent selection sharing the same session. Optional link checks own fields from the first to the second object.',
      selectors:'String arrays starting with a service name. Witness paths are relative to each candidate and only filter it.',
      trace:'Report observed retaining paths for retired objects.',
      check:'Add paths, an array of 1 to 8 [service, step, ...] arrays, to test endpoint identity in a fresh session.'},
    scope};
  const o=parse(args,options);
  for(const name of options)assert(o[name]?.trim(),'Missing --'+name);
  const kind=o.mode;
  assert(['trace','check'].includes(kind),'Expected --mode trace or check');
  const config=resolve(o.config),parent=resolve(o.output),spec=selection(o.selection,kind);
  const {project}=await import('../toolbox/run.mjs');
  project(config);
  const {chrome}=read(join(root,'experiments/ownership/budget.json'));
  assert(typeof chrome==='string'&&chrome,'Missing Chrome version');
  mkdirSync(dirname(parent),{recursive:true});
  mkdirSync(parent);
  save(join(parent,'selection.json'),spec);
  const result={status:'failed',mode:kind,directory:parent,selection:spec,scope};
  try{
    const capture=run??(await import('../experiments/holdout-225/run.mjs')).runLocal;
    const {dir,r,receipt}=await capture({config,kind,parent,spec,chrome});
    Object.assign(result,{session:dir,sessionSha256:receipt.sha,stage:receipt.stage,
      operation:receipt.operation,elapsedMs:receipt.elapsedMs});
    if(!receipt.ok||!receipt.strict)result.error=receipt.reason??'Session verification failed';
    else{
      result.facts=r.facts.filter(f=>f.role!=='warmup');
      if(receipt.also)Object.assign(result,{also:receipt.also,links:receipt.links,reason:receipt.reason});
      result.peerBehavior=r.peer;
      result.reopen=r.reopen;
      if(kind==='check')result.checks=receipt.checks;
      else result.paths=result.facts.filter(f=>f.role==='retired').map(({phase,slot})=>{
        const {status,reason,id,path}=r.heap.paths[slot];
        return {phase,slot,status,reason,id,path};
      });
      result.status='completed';
    }
  }catch(error){result.error=error.message;}
  save(join(parent,'result.json'),result);
  return result;
}

if(process.argv[1]===import.meta.filename){
  const result=await execute(process.argv.slice(2)).catch(error=>({status:'failed',error:error.message}));
  process.stdout.write(JSON.stringify(result)+'\n');
  if(result.status==='failed')process.exitCode=1;
}
