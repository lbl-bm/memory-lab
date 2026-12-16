import assert from 'node:assert/strict';
import { spawnSync,execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { stage,base,vs } from './hosts.mjs';
import { processBatch,read,save,ms,dispose } from './offline.mjs';
import { hash } from '../../src/config.mjs';
import { checkCodeMirror } from '../timer-identity/packet.mjs';
import { material } from '../timer-identity/transfer/material.mjs';
import { verifyApp } from '../probe-evidence/evaluator/verify.mjs';

const here=import.meta.dirname;
const git=(...args)=>execFileSync('git',args,{windowsHide:true,encoding:'utf8'}).trim();
const runtime=read(join(here,'../callback-identity/runtime.json'));
const cm=read(join(here,'../callback-identity/transfer/result.json'));
const tag=read(join(here,'../timer-identity/transfer/result.json'));
const grid=read(join(here,'../probe-evidence/evaluator/key.json'));
const oss=read(vs+'evaluator/key.json').cases.find(c=>c.id==='VS02');
const inputs={
  H01:{root:'holdout-0f8a0e02-3b67-4be5-85f9-37dc9e3d065f',old:grid.before.revision,fixed:grid.fixed.revision},
  H02:{root:cm.cache,old:cm.old.sha,fixed:cm.fixed.sha},
  H03:{root:tag.cache,old:tag.old.sha,fixed:tag.fixed.sha},
  VS02:{root:'code-pairs',old:oss.before,fixed:oss.fixed},
};
const root=id=>resolve('runs',inputs[id].root);
const app=(id,side)=>join(root(id),id==='H01'?'sealed-'+side:side);
const ids=process.argv.slice(2);
assert.ok(ids.length && new Set(ids).size===ids.length && ids.every(id=>Object.hasOwn(inputs,id)));
assert.equal(process.version,'v'+runtime.node);
assert.equal(read('node_modules/memlab/package.json').version,'2.0.6');
assert.equal(git('diff',base,'--name-only','--','src','experiments/timer-identity','experiments/callback-identity',
  'experiments/probe-evidence','experiments/decision','package.json','pnpm-lock.yaml'),'');
const files=['protocol.md','run.mjs','run.ps1','hosts.mjs','offline.mjs','graph.mjs','capture.mjs','usage.mjs'];
const seals=()=>Object.fromEntries(files.map(file=>[file,hash(readFileSync(join(here,file)))]));
const start=new Date().toISOString();
const home=mkdtempSync(resolve('runs','route-'));
console.log('Receipt',home);
const proof={base,launch:git('rev-parse','HEAD'),runtime,memlab:'2.0.6',start,inputs,ids,seals:seals()};
save(join(home,'start.json'),proof);

function verify(id) {
  if (id==='H01') {
    const a=verifyApp(root(id),app(id,'old'),'before'),b=verifyApp(root(id),app(id,'fixed'),'fixed');
    assert.equal(a.modules,b.modules);
  }
  if (id==='H02') checkCodeMirror(root(id));
  if (id==='H03') for (const side of ['old','fixed']) {
    const {sha,tree,files}=tag[side];
    assert.deepEqual(material(root(id),side,app(id,side)),{sha,tree,files});
  }
  if (id==='VS02') assert.equal(git('-C',root(id),'rev-parse',oss.fixed+'^1'),oss.before);
}

function run(batch,id,side,heap,log) {
  const temp=join(batch,'temporary');
  mkdirSync(temp);
  const env={...process.env,ROUTE_BATCH:batch,ROUTE_HEAP:heap?'yes':'no',
    APP_ROOT:app(id,side),TMP:temp,TEMP:temp,TMPDIR:temp};
  function step(name,exe,args,cwd=batch) {
    const t=performance.now();
    const result=spawnSync(exe,args,{env,cwd,encoding:'utf8',windowsHide:true,maxBuffer:8*1024**2});
    const text=result.stdout??'';
    const file=join(batch,name+'.log');
    writeFileSync(file,text+'\n'+(result.stderr??''),{flag:'wx'});
    log.steps[name]={ms:ms(t),exit:result.status};
    if (id==='VS02' && name==='measure') {
      const path=text.split(/\r?\n/)[0].replaceAll('\\','/');
      if (/^runs\/vscode-addon-[\w-]+\/result.json$/.test(path)) log.vs=path;
    }
    if (result.status!==0) throw Error(name+' exit '+result.status+' '+(result.error??'')+' see '+file);
    return text;
  }
  if (id==='VS02') {
    step('measure',process.execPath,[join(batch,vs,'run.mjs'),'VS02'],process.cwd());
    assert.ok(log.vs && read(log.vs).cases[0].parity);
  } else if (id==='H01') {
    step('measure',process.execPath,['editor-trial.mjs','--score','evidence']);
  } else {
    step('install','cmd.exe',['/d','/c','pnpm.cmd install --offline --prod --frozen-lockfile --ignore-scripts']);
    for (const s of ['freeze','measure','verify']) step(s,process.execPath,['run.mjs',s]);
  }
}

const batches=[];
for (const id of ids) {
  const start=performance.now();
  try { verify(id); }
  catch(e) {
    batches.push({id,error:e.message});
    console.error(id,'preflight failed',e.message);
    continue;
  }
  console.log(id,'verified',ms(start),'ms');
  for (const heap of [false,true]) for (const side of id==='VS02'?['pair']:['old','fixed']) {
    const label=[id,side,heap?'heap':'plain'].join('-');
    const batch=join(home,label);
    const time=performance.now();
    const log={label,id,side,heap,started:new Date().toISOString(),steps:{},errors:[]};
    batches.push(log);
    mkdirSync(batch);
    console.log(log.started,label);
    try {
      assert.deepEqual(seals(),proof.seals);
      stage(batch,id);
      log.exportMs=ms(time);
      run(batch,id,side,heap,log);
      assert.equal(readdirSync(join(batch,'sidecars')).length,id==='VS02'?12:6);
    } catch(e) { log.errors.push(e.message); }
    try {
      if (heap && existsSync(join(batch,'sidecars'))) processBatch(batch);
    } catch(e) { log.errors.push(e.message); }
    finally {
      if (existsSync(join(batch,'scratch'))) dispose(batch);
    }
    log.elapsedMs=ms(time);
    log.finished=new Date().toISOString();
    save(join(batch,'batch.json'),log);
    console.log(label,log.elapsedMs,'ms',log.errors.length?log.errors:'completed');
  }
}
const ok=batches.every(b=>!b.error && !b.errors.length);
save(join(home,'end.json'),{ok,finished:new Date().toISOString(),batches});
console.log('Finished',relative(process.cwd(),home),ok);
if (!ok) process.exitCode=1;
