import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const [dest,inputs='runs/locked',scores='runs']=process.argv.slice(2);await mkdir(dest);
const rows=[];
for(const [part,id] of [['dev','D1'],['held','H1'],['held','H7'],['confirm','S3']])for(const repeat of ['a','b']){
 const folder=resolve(inputs,'r11-'+part+'-'+repeat,id),order=repeat==='a'?['r4','r11']:['r11','r4'];
 for(const method of order){
  const command=resolve(scores,'eval-'+part,method,'src/cli.mjs');
  const args=[command,'candidates','--rank-retention','--series',join(folder,'usual/series.json'),'--output',resolve(dest,id,repeat,method)];
  if(method==='r11')args.push('--paired-workflow',join(folder,'pair.json'));
  const start=performance.now(),p=spawnSync(process.execPath,args,{windowsHide:true,timeout:175000,encoding:'utf8',maxBuffer:8*1024**2});
  const ms=Math.round(performance.now()-start);assert.ok([0,2].includes(p.status),p.stderr);
  const env=JSON.parse(p.stdout),r=JSON.parse(await readFile(env.resultPath,'utf8'));
  rows.push({part,id,repeat,method,wallMs:ms,baseWorkerMs:r.resources.elapsedMs,contrastMs:r.pairedWorkflow?.work.ms??0,
   peakKiB:Math.max(r.resources.maxRssKiB,r.pairedResources?.maxRssKiB??0),args});
 }
}
await writeFile(join(dest,'results.json'),JSON.stringify(rows,null,2)+'\n',{flag:'wx'});console.log('serial runs',rows.length);
