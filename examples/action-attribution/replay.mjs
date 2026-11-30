import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,mkdtemp} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {root,home,engines} from './tools.mjs';
const [output,rawArg='runs',mode='locked']=process.argv.slice(2);
if(!output||!['locked','recapture'].includes(mode))throw Error('Usage: replay.mjs NEW_OUTPUT RAW_DIRECTORY [locked|recapture]');
const out=resolve(output),raw=resolve(rawArg);await mkdir(out);
const engineHome=join(root,'configs');await mkdir(engineHome,{recursive:true});const engine=await mkdtemp(join(engineHome,'r14-replay-'));
await engines(engine);
function run(path,...args){
  const p=spawnSync(process.execPath,[path,...args],{cwd:root,stdio:'inherit',windowsHide:true});
  assert.equal(p.status,0,path+' failed');
}
if(mode==='recapture'){
  await mkdir(raw,{recursive:true});
  for(const rep of ['a','b'])run(join(root,'examples/local-release/capture.mjs'),join(raw,'r14-'+rep),rep,'capture','all','disclosure');
}
for(const rep of ['a','b']){
  for(const part of ['early','late'])run(join(home,'history.mjs'),join(out,'history-'+rep+'-'+part),rep,part,engine);
  for(const set of ['original','new'])run(join(home,'evaluate.mjs'),join(out,set+'-'+rep),rep,set,engine,raw,'score',mode);
}
for(const k of ['suite','defaults','guards'])run(join(home,'checks.mjs'),join(out,k),engine,k,raw);
run(join(home,'expand.mjs'),'batch',out,join(out,'expanded'));
for(const rep of ['a','b'])for(const set of ['original','new'])run(join(home,'evaluate.mjs'),join(out,'timing-'+set+'-'+rep),rep,set,engine,raw,'timing',mode);
run(join(home,'report.mjs'),out,join(out,'report'),raw,mode);
run(join(home,'verify.mjs'),join(out,'report/results.json'));
