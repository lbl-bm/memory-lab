import {mkdir,readFile,access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {randomUUID,randomBytes} from 'node:crypto';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';

const [rootArg,rep,only]=process.argv.slice(2);
if(!rootArg||!['a','b'].includes(rep))throw Error('capture.mjs OUTPUT a|b [family-case]');
const root=resolve(rootArg);await mkdir(root,{recursive:true});
const plan=JSON.parse(await readFile(new URL('plan.json',import.meta.url)));
const families=['download','indexeddb'],cases=families.flatMap(family=>Object.keys(plan.cases).map(kind=>({family,kind,name:family+'-'+kind})));
if(rep==='b')cases.reverse();
for(const [i,c] of cases.entries()){
 if(only&&only!==c.name)continue;
 const folder=join(root,c.name);
 try{await access(join(folder,'pair.json'));continue;}catch{}
 await mkdir(folder,{recursive:true});
 let cfg;const configPath=join(folder,'evaluation-only.json');
 try{cfg=JSON.parse(await readFile(configPath));}catch{const word=()=>randomBytes(9).toString('hex');
   cfg={...c,rep,run:randomUUID(),focus:i%2?'right':'left',inputs:{left:word(),right:word()},tags:Array.from({length:5},word)};await save(configPath,cfg);}
 const desc={version:'local-release/1',run:cfg.run,operation:{scope:'#desk',selector:'#deliver-'+cfg.focus,region:'#main'},arms:{}};
 for(const arm of (i%2?['reference','usual']:['usual','reference'])){
   const dir=join(folder,arm),file=join(dir,'capture.json');
   try{await access(file);}catch{const child=spawnSync(process.execPath,['examples/active-drain/arm.mjs',dir,arm,configPath],{windowsHide:true,encoding:'utf8',timeout:120000});
     if(child.status!==0)throw Error(c.name+' '+arm+' '+(child.stderr||child.stdout||child.error?.message));}
   const {files}=JSON.parse(await readFile(file));
   desc.arms[arm]={protocol:arm+'/protocol.json',protocolSha256:files['protocol.json'],local:arm+'/local.json',localSha256:files['local.json'],
     ...(arm==='usual'?{series:arm+'/series.json',seriesSha256:files['series.json']}:{})};
 }
 await save(join(folder,'pair.json'),desc);console.log(rep,c.name,sha(await readFile(join(folder,'pair.json'))));
}
