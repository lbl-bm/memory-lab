import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {root,json,save,histories} from './common.mjs';
import {digest,hash} from '../paired-lifecycle/score.mjs';
const [outArg,engArg='runs/engines',rawArg='runs']=process.argv.slice(2);if(!outArg)throw Error('Usage: guards.mjs NEW_OUTPUT [ENGINES] [RAW_PARENT]');
const out=resolve(outArg);await mkdir(out);
const guards=[];
for(const [label,series] of [['historical',resolve(root,histories.quality,'quality-v1/A01/series.json')],['new',resolve(rawArg,'r12-a/C1/usual/series.json')]]){
 for(const ranked of [false,true]){
  const methods={};
  for(const version of ['r4','r11','r12']){
   const flags=ranked?['--rank-retention']:[];
   const dest=join(out,label+'-'+ranked+'-'+version),args=[resolve(engArg,version,'src/cli.mjs'),'candidates',...flags,'--series',series,'--output',dest];
   const invocation=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,timeout:120000});
   assert.ok([0,2].includes(invocation.status),invocation.stderr);
   const p=JSON.parse(invocation.stdout),report=await json(p.resultPath);delete report.resources;
   methods[version]={exit:invocation.status,evidenceHash:hash(report),markdownHash:digest(await readFile(p.markdownPath)),
    status:report.status,rankPresent:!!report.retentionRanking,pairedPresent:!!report.pairedWorkflow||!!report.pairedEntry};
  }
  const ok=['r11','r12'].every(k=>hash(methods.r4)===hash(methods[k]));
  guards.push({label,ranked,methods,ok});assert.ok(ok);
 }
}
await save(join(out,'results.json'),guards);console.log(guards.map(r=>[r.label,r.ranked,r.ok]));
