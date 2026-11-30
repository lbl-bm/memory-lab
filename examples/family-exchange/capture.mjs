import {mkdir,readFile,access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {randomUUID,randomBytes} from 'node:crypto';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';

const [outArg,rep]=process.argv.slice(2),base=resolve(outArg);
if(!['a','b'].includes(rep))throw Error('capture.mjs NEW_OUTPUT a|b');
const plan=JSON.parse(await readFile(new URL('plan.json',import.meta.url))),kinds=Object.keys(plan.cases);
await mkdir(base,{recursive:true});if(rep==='b')kinds.reverse();
for(const kind of kinds){
 const ix=Object.keys(plan.cases).indexOf(kind),dir=join(base,kind);await mkdir(dir,{recursive:true});
 try{await access(join(dir,'pair.json'));continue;}catch{}
 const config=join(dir,'evaluation-only.json');let cfg;
 try{cfg=JSON.parse(await readFile(config));}catch{const token=()=>randomBytes(9).toString('hex');
  cfg={workflow:'mailbox',family:'indexeddb',kind,rep,run:randomUUID(),focus:(ix+Number(rep==='b'))%2?'right':'left',inputs:{left:token(),right:token()},tags:Array.from({length:5},token)};
  await save(config,cfg);}
 const d={version:'local-release/1',run:cfg.run,operation:{scope:'#desk',selector:'#deliver-'+cfg.focus,region:'#main'},arms:{}};
 for(const arm of (ix+Number(rep==='b'))%2?['reference','usual']:['usual','reference']){
   const folder=join(dir,arm);try{await access(join(folder,'capture.json'));}catch{
    const p=spawnSync(process.execPath,['examples/active-drain/arm.mjs',folder,arm,config],{encoding:'utf8',windowsHide:true,timeout:120000});
    if(p.status!==0)throw Error(kind+' '+arm+' '+(p.stderr||p.stdout||p.error?.message));}
   const cap=JSON.parse(await readFile(join(folder,'capture.json'))),f=cap.files;
   d.arms[arm]={protocol:arm+'/protocol.json',protocolSha256:f['protocol.json'],local:arm+'/local.json',localSha256:f['local.json'],...(arm==='usual'?{series:'usual/series.json',seriesSha256:f['series.json']}:{})};
 }
 await save(join(dir,'pair.json'),d);console.log(rep,kind,sha(await readFile(join(dir,'pair.json'))));
}
