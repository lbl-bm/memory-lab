#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { resolve,join } from 'node:path';
import { buildInfo,parse,read,root,modes,version } from './lib.mjs';
import { recordInspection } from './natural/client.mjs';

const output=resolve(root,'runs/toolbox');
const dataset=join(root,'benchmarks/frontend-v1/manifest.json');
export function capabilities() {
  return {format:'memory-lab-tools/1', tool:buildInfo(),mode:'Standard',modes,
    commands:[
      'list','inspect --config <project.json> [--mode baseline|heap|probe|combined] [--output <dir>]',
      'review --session <dir> [--draft <json>] [--config <project.json>]','compare --before <dir> --after <dir>',
      'memsafe --input <virtual-files.json>','prepare [--cases <id,id>]',
      'build [--suite smoke|standard|full] [--output <dir>]',
      'batch --cases <id,id> [--output <dir>]','verify --batch <dir>','core --help'],
    defaults:{inspect:'heap',build:'standard',probe:false,memsafe:false,downloads:false},
    scope:'Loopback and trusted local scenarios. Heap paths and static hints are not source-write proof.',
    dataset:read(dataset).id};
}

function required(value,name) {
  if (!value) throw Error('Missing --'+name);
  return value;
}
function scan(input) {
  const child=spawnSync(process.execPath,['--max-old-space-size=384',join(root,'toolbox/memsafe/cli.mjs'),'scan','--stdin'],{
    input:JSON.stringify(input),encoding:'utf8',timeout:20000,maxBuffer:4*1024**2,windowsHide:true});
  if (child.status!==0) throw Error(child.error?.message??'MemSafe rejected the input or exceeded its budget');
  return {status:'completed',scope:'static-hints-only',result:JSON.parse(child.stdout)};
}

export async function execute(args,log=console.error,binding={}) {
  const [cmd='help',...rest]=args;
  if (['--help','help'].includes(cmd)) return capabilities();
  if (cmd==='--version') return {version,...buildInfo()};
  if (cmd==='list') return read(dataset);
  if (cmd==='memsafe') return scan(read(required(parse(rest,['input']).input,'input')));
  if (cmd==='inspect') {
    const o=parse(rest,['config','mode','output']),mode=o.mode??'heap';
    if (!modes.includes(mode)) throw Error('Unknown capture mode');
    const {project,prepare,runSession}=await import('./run.mjs');
    const p=project(required(o.config,'config'));
    const app=await prepare(p,['probe','combined'].includes(mode));
    const {dir,report}=await runSession(app,mode,o.output??output);
    const after=(binding.role??p.role)==='after';
    if (report.status!=='completed'){
      if(after)recordInspection({directory:dir,project:app.details,status:'failed'},null,binding.journal);
      return {status:'failed',directory:dir,error:report.error,stage:report.stage};
    }
    const start=performance.now();
    const receipt=(await import('./review.mjs')).inspectReceipt(dir,{sourceRoot:app.app?.base,after});
    if(after)recordInspection(receipt,Math.round(performance.now()-start),binding.journal);
    return receipt;
  }
  if (cmd==='review') {
    const o=parse(rest,['session','draft','config']);
    const sourceRoot=o.config?(await import('./run.mjs')).project(o.config).app?.root:undefined;
    return (await import('./review.mjs')).inspectReceipt(required(o.session,'session'),
      {sourceRoot,draft:o.draft&&read(o.draft)});
  }
  if (cmd==='compare') {
    const o=parse(rest,['before','after']);
    const {verifySession,compare}=await import('./review.mjs');
    return compare(verifySession(required(o.before,'before')),verifySession(required(o.after,'after')));
  }
  if (['prepare','build','batch','verify'].includes(cmd)) {
    const {select,evaluate,verifyBatch}=await import('../benchmarks/frontend-v1/batch.mjs');
    if (cmd==='verify') return verifyBatch(required(parse(rest,['batch']).batch,'batch'));
    if (cmd==='prepare') {
      const o=parse(rest,['cases']);
      const specs=select(o.cases?undefined:'standard',o.cases).filter(s=>s.driver==='upstream');
      if (!specs.length) throw Error('No external input requested');
      return (await import('../benchmarks/frontend-v1/prepare.mjs')).prepareInputs(specs.map(s=>s.id));
    }
    const o=parse(rest,[cmd==='batch'?'cases':'suite','output']);
    if (cmd==='batch') required(o.cases,'cases');
    const {dir,result}=await evaluate(cmd==='batch'?undefined:o.suite??'standard',o.cases,o.output??output,log);
    return {directory:dir,report:join(dir,'result.json'),...result};
  }
  throw Error('Unknown command. Run node toolbox/cli.mjs --help');
}

if (process.argv[1]===import.meta.filename) {
  try {
    if (process.argv[2]==='core') {
      const args=process.argv.slice(3);
      if (['handoff','repair-check'].includes(args[0]) && !args.includes('--json')) args.push('--json');
      const c=spawnSync(process.execPath,[join(root,'src/cli.mjs'),...args],{stdio:'inherit',windowsHide:true});
      process.exitCode=c.status??1;
    } else {
      const result=await execute(process.argv.slice(2));
      process.stdout.write(JSON.stringify(result)+'\n');
      process.exitCode=({failed:1,incomplete:2,'not-verified':3})[result.status]??0;
    }
  } catch(error) {
    process.stdout.write(JSON.stringify({status:'failed',error:error.message})+'\n');
    process.exitCode=1;
  }
}
