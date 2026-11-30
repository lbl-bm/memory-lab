import {spawnSync} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {engines} from './common.mjs';
const [output,rawArg='runs',mode='locked']=process.argv.slice(2);
if(!output||!['locked','recapture'].includes(mode))throw Error('Usage: replay.mjs NEW_OUTPUT [RAW_PARENT] [locked|recapture]');
const out=resolve(output),raw=resolve(rawArg),eng=join(out,'engines');
await mkdir(out);await engines(eng,'6e094849fc1af69655e4df8c77336a7d703a0c4f');
function run(script,...args){
 const r=spawnSync(process.execPath,[join('examples','paired-entry',script+'.mjs'),...args],{windowsHide:true,stdio:'inherit'});
 if(r.status!==0)throw Error(script+' exited '+r.status);
}
if(mode==='recapture'){
 // Deliberately new collection roots only; capture.mjs refuses an occupied destination.
 for(const [i,label] of ['a','b'].entries())run('capture',join(raw,'r12-'+label),String(i),'capture');
}
for(const s of ['h1','h2','h3','r11-a','r11-b','new-a','new-b','timing-a','timing-b'])
 run('evaluate',join(out,'score-'+s),s,raw,eng,mode);
run('qa',join(out,'qa-r12'));run('guards',join(out,'guards-r12'),eng,raw);
run('report',out,join(out,'report'),raw);
run('verify',join(out,'report','results.json'));
console.log('Aggregate report: '+join(out,'report','results.json'));
