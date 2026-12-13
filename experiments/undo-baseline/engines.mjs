// Only anonymous snapshot projections enter the working directory.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { basename,join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { file,hash,read,repo } from '../../src/experiment/io.mjs';
import { digest } from '../../src/experiment/protocol.mjs';
import { tools,inspect } from '../../src/experiment/tools.mjs';
import { sha256 } from '../../src/heap-identity.mjs';
import { fromMeta } from '../decision/engines.mjs';
import { config,local,name } from './setup.mjs';

export const jobs=[
  ['A','find-leaks','mounted'],['A','find-leaks-selected-js-objects','mounted'],
  ['B','candidates','series'],['supplement','unbound-object','series']
];
export function projection(context,track){
  assert.deepEqual(context.heaps.map(h=>[h.phase,h.cycle]),config.checkpoints);
  assert.equal(new Set(context.heaps.map(h=>h.sha256)).size,6);
  assert.deepEqual(context.common,config.common);
  assert.deepEqual(context.budget,config.budget);
  assert.deepEqual(context.runtime,config.runtime);
  for(const h of context.heaps){
    assert.deepEqual(Object.keys(h).sort(),['bytes','cycle','phase','sha256']);
    assert.match(h.sha256,/^[0-9a-f]{64}$/);
    assert.ok(h.bytes>0 && Number.isSafeInteger(h.bytes));
  }
  return config.tracks[track].map(i=>context.heaps[i]);
}

export function readsMatch(expected,passes){
  const unique=new Map();
  for(const row of passes){
    const i=expected.findIndex((_,k)=>row.file==='s'+(k+1)+'.heapsnapshot');
    if(i<0 || expected[i].bytes!==row.bytes || expected[i].sha256!==row.sha256) return false;
    unique.set(i,true);
  }
  return expected.every((_,i)=>[...unique.keys()][i]===i);
}
function nativePaths(result) {
  return result.groups.flatMap(g=>g.instances.map(row=>{
    const trace=row.path.path ?? row.path.witnessPath;
    return {id:row.nodeId,via:trace?.edges.map(e=>e.source.id) ?? []};
  }));
}

function machine(dir,mode,child,consumed) {
  const native=mode==='candidates', series=mode==='unbound-object';
  const invoke=native?JSON.parse(child.stdout):null;
  const path=native?invoke.resultPath:join(dir,'data/out',series?'unbound-object.csv':'leaks.txt');
  const noGrowth=series && !existsSync(path) && Buffer.concat([child.stdout,child.stderr]).includes('No increasing objects found');
  if(!noGrowth && !existsSync(path)) return null;
  const doc=noGrowth?Buffer.alloc(0):readFileSync(path);
  let paths,completion='completed';
  if(native){
    const result=JSON.parse(doc);
    completion=inspect('native',{invocation:invoke,result},consumed).completion;
    paths=nativePaths(result);
  } else if(series) {
    paths=noGrowth ? [] : doc.toString().trim().split('\n').map(line=>{
      // CSV has name, id, type, then one retained-size column per snapshot.
      const parts=line.split(',');
      const id=Number(parts.at(-consumed.length-2));
      assert.ok(Number.isSafeInteger(id) && id>0 && ['object','closure','regexp'].includes(parts.at(-consumed.length-1)));
      return {id,via:null};
    });
  } else {
    const traces=fromMeta(doc.toString());
    if (!traces) return null;
    paths=traces.map(p=>({id:p.id,via:p.links.map(e=>e[0])}));
  }
  return {reported:paths.length,completion,sampled:child.stderr.includes('Sampling trace'),
    endpoints:paths.slice(0,config.budget.reportEndpoints),reportBytes:noGrowth?null:doc.length,
    reportHash:noGrowth?null:hash(path)};
}

export function analyze(root,capture,[arm,mode,track]) {
  const dir=mkdtempSync(join(root,'worker-'));
  try {
    const {context}=capture, data=join(dir,'input');
    mkdirSync(data);
    const consumed=projection(context,track);
    const paths=consumed.map((p,i)=>{
      const path=join(data,'s'+(i+1)+'.heapsnapshot');
      copyFileSync(join(capture.dir,name(p.phase,p.cycle)),path);
      return path;
    });
    const verify=()=>assert.deepEqual(paths.map(hash),consumed.map(h=>h.sha256));
    const native=arm==='B';
    const prefix=['--expose-gc','--max-old-space-size='+config.budget.oldSpaceMiB,'--import',
      file('experiments/triplet/terminal.mjs'),file('node_modules/memlab/bin/memlab')];
    const report={runId:context.epoch,artifacts:consumed.map((p,i)=>({...p,path:'input/'+basename(paths[i])}))};
    const args=native?tools.native.args({folder:dir,report,inputs:consumed}):
      arm==='supplement'?[...prefix,'analyze','unbound-object','--snapshot-dir',data,'--work-dir',dir]:
      [...prefix,'find-leaks','--baseline',paths[0],'--target',paths[1],'--final',paths[2],'--work-dir',dir,
        ...(mode==='find-leaks'?[]:['--trace-all-objects=selected-js-objects'])];
    verify();
    const start=performance.now();
    const child=spawnSync(process.execPath,args,{cwd:dir,env:{TZ:config.runtime.timezone,HOME:dir,NO_COLOR:'1',
      NODE_OPTIONS:'--import='+pathToFileURL(local('read-meter.mjs')).href},
      timeout:config.budget.wallMs,maxBuffer:config.budget.maxBuffer});
    const wallMs=Math.round(performance.now()-start);
    verify();
    const log=join(dir,'reads.jsonl');
    const reads=existsSync(log)?readFileSync(log,'utf8').trim().split('\n').map(line=>JSON.parse(line)):[];
    const passes=[],prefixes=[];
    for(const r of reads){
      const i=paths.findIndex(p=>basename(p)===r.file);
      assert.ok(i>=0);
      if(r.bytes===consumed[i].bytes) passes.push(r);
      else {
        assert.ok(r.bytes>0 && r.bytes<consumed[i].bytes);
        assert.equal(r.sha256,sha256(readFileSync(paths[i]).subarray(0,r.bytes)));
        prefixes.push(r);
      }
    }
    const verified=readsMatch(consumed,passes);
    const allTouched=paths.every(p=>reads.some(r=>r.file===basename(p)));
    const run={arm,mode,track,input:digest({...context,heaps:consumed}),consumed,passes,prefixes,verified,allTouched,
      command:['node',...args.map(s=>s.replaceAll(dir,'$DIR').replaceAll(repo,'$REPO/'))],
      exit:child.status,wallMs,signal:child.signal,stdoutBytes:child.stdout?.length,stderrBytes:child.stderr?.length};
    if(child.error || !(child.status===0 || native && child.status===2))
      return {...run,status:'failed',reason:child.error?.code ?? 'tool-exit',data:null};
    const output=machine(dir,mode,child,consumed);
    return {...run,status:!allTouched?'unverified':!output?'unparsed':output.reported?'reported':'abstain',data:output};
  } finally {rmSync(dir,{recursive:true,force:true});}
}
