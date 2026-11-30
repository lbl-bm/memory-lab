import {execFileSync,spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {save,sha} from '../paired-lifecycle/collect.mjs';
const out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
const files=execFileSync('git',['ls-files','-z','--','test/*.test.mjs'],{encoding:'utf8'}).split('\0').filter(Boolean);
const results={};
for(const [kind,paths] of [['focused',['test/aba-ownership.test.mjs','test/retention-ranking.test.mjs']],['full',files]]){
  const argv=['--test','--test-concurrency=1','--test-reporter=tap',...paths],start=performance.now();
  const p=spawnSync(process.execPath,argv,{windowsHide:true,encoding:'utf8',maxBuffer:64*1024**2,timeout:25*60*1000});
  const log=p.stdout+'\n'+p.stderr;await writeFile(join(out,kind+'.tap'),log,{flag:'wx'});
  const value=k=>Number(log.match(new RegExp('^# '+k+' (\\d+)','m'))?.[1]??-1);
  results[kind]={argv,status:p.status,error:p.error?.message??null,ms:Math.round(performance.now()-start),files:paths.length,
    tests:value('tests'),pass:value('pass'),fail:value('fail'),skipped:value('skipped'),cancelled:value('cancelled'),
    failures:[...log.matchAll(/^not ok \d+ - ([^\r\n]+)/gm)].map(m=>m[1]),logSha256:sha(Buffer.from(log))};
  console.log(kind,results[kind].tests,results[kind].pass,results[kind].fail,results[kind].failures);
}
const historical=JSON.parse(await readFile('examples/observation-capability/results.json')).suite;
results.previous={...historical,failures:historical.failures.map(s=>s.replace(/^not ok \d+ - /,''))};
await save(join(out,'results.json'),results);
if(results.focused.fail!==0||JSON.stringify([...results.full.failures].sort())!==JSON.stringify([...results.previous.failures].sort()))process.exitCode=1;
