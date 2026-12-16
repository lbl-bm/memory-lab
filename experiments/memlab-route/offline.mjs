import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync, realpathSync, lstatSync, readdirSync } from 'node:fs';
import { join, resolve, basename, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { hash } from '../../src/config.mjs';
import { displayed } from './graph.mjs';

const here=import.meta.dirname;
export const read=file=>JSON.parse(readFileSync(file));
export const save=(file,value)=>writeFileSync(file,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
export const ms=start=>Math.round(performance.now()-start);
export function dispose(batch) {
  const tmp=join(batch,'scratch');
  assert.equal(dirname(realpathSync(tmp)),realpathSync(batch));
  assert.equal(basename(realpathSync(tmp)),'scratch');
  assert.ok(!lstatSync(tmp).isSymbolicLink());
  rmSync(tmp,{recursive:true,maxRetries:8,retryDelay:250});
}
function child(step,dir,scratch,script,args) {
  const start=performance.now();
  const usage=join(dir,step+'-usage.json');
  const env={...process.env,ROUTE_USAGE:usage,CI:'1',NO_COLOR:'1',TMP:scratch,TEMP:scratch,TMPDIR:scratch};
  try {
    execFileSync(process.execPath,['--expose-gc','--max-old-space-size=2048','--import',
      pathToFileURL(join(here,'usage.mjs')).href,script,...args],
      {cwd:scratch,windowsHide:true,timeout:180000,env,stdio:['ignore','pipe','pipe'],maxBuffer:8*1024**2});
    return {status:'ok',ms:ms(start),...read(usage)};
  } catch(e) {
    return {status:'failed',ms:ms(start),code:e.status,reason:e.code??String(e.stderr||e.message).slice(-1200)};
  }
}
export function offline(batch,name) {
  const scratch=join(batch,'scratch',name), dir=join(batch,'sidecars',name);
  const {shots}=read(join(dir,'capture.json'));
  assert.deepEqual(shots.map(s=>s.phase),['A','B','F']);
  const files=shots.map(s=>join(scratch,s.phase+'.heapsnapshot'));
  const verify=()=>files.forEach((f,i)=>assert.equal(hash(readFileSync(f)),shots[i].sha256));
  const work=join(scratch,'memlab');
  mkdirSync(work);
  verify();
  const detection=child('default',dir,scratch,resolve(here,'../../src/memlab-worker.mjs'),[...files,work]);
  verify();
  if (detection.status==='ok') {
    const bytes=readFileSync(join(work,'candidates.json'));
    detection.digest=hash(bytes);
    const raw=JSON.parse(bytes);
    detection.groups=raw.length;
    try {
      const paths=displayed(raw);
      save(join(dir,'display.json'),paths);
      detection.displayHash=hash(readFileSync(join(dir,'display.json')));
    } catch (error) {
      detection.displayError=error.message;
      save(join(dir,'unparsed-paths.json'),raw.map(g=>Object.keys(g).filter(k=>/^\d+:/.test(k))));
    }
  }
  const query=child('query',dir,scratch,join(here,'graph.mjs'),[files.at(-1),dir]);
  verify();
  if (query.status==='ok') query.digest=hash(readFileSync(join(dir,'query.json')));
  const result={detection,query,hashesVerified:true};
  save(join(dir,'offline.json'),result);
  return result;
}

export function processBatch(batch) {
  let failed=false;
  for (const name of readdirSync(join(batch,'sidecars'))) {
    try {
      const {detection:a,query:b}=offline(batch,name);
      console.log(name,'MemLab',a.status,a.ms,'ms','query',b.status,b.ms,'ms');
      if (a.status!=='ok'||a.displayError||b.status!=='ok') failed=true;
    } catch(error) {
      failed=true;
      save(join(batch,'sidecars',name,'failed.json'),{error:error.message});
    }
  }
  if (failed) throw Error('One or more incomplete analyses');
}
