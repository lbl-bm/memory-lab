import {spawnSync} from 'node:child_process';
import {mkdir,mkdtemp} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {root,archive} from './eval-tools.mjs';
const [outArg,rawArg='runs/r13-local',mode='locked']=process.argv.slice(2);
if(!outArg||!['locked','recapture'].includes(mode))throw Error('Usage: replay.mjs NEW_OUTPUT RAW_PARENT [locked|recapture]');
const out=resolve(outArg),raw=resolve(rawArg);await mkdir(out);
const engineHome=await mkdtemp(join(root,'runs','r13-frozen-')),eng=join(engineHome,'engines');
await archive(eng);
function run(script,...args){const p=spawnSync(process.execPath,[join(root,'examples','local-release',script+'.mjs'),...args],{cwd:root,stdio:'inherit',windowsHide:true});if(p.status!==0)throw Error(script+' exited '+p.status);}
if(mode==='recapture'){await mkdir(raw,{recursive:true});for(const rep of ['a','b'])run('capture',join(raw,'r13-'+rep),rep,'capture');}
for(const rep of ['a','b']){
 for(const part of ['early','late'])run('history',join(out,'history-'+rep+'-'+part),rep,part,eng);
 run('evaluate',join(out,'score-'+rep),rep,raw,eng,'all',mode);
}
run('guards',join(out,'guards'),raw,eng);run('defaults',join(out,'defaults'),eng,raw);run('check-suite',join(out,'qa'));
for(const rep of ['a','b'])run('evaluate',join(out,'timing-'+rep),rep,raw,eng,'serial',mode);
run('report',out,join(out,'report'),raw);run('verify',join(out,'report','results.json'));
console.log(join(out,'report','results.json'));
