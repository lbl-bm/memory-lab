import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {save,sha} from '../paired-lifecycle/collect.mjs';
import {json,hash,invoke,legacy,archivedR4} from './grade.mjs';
const out=resolve(process.argv[2]??'runs/checks');await mkdir(out,{recursive:true});
const guards=await json(join(legacy,'runs/guards/guards.json')),invalid=[];
for(const v of guards){
 const dir=join(legacy,'runs/guards',v.name),r=await invoke('exchange',join(dir,'usual/series.json'),join(dir,'pair.json'),join(out,'guards',v.name));
 const a=r.raw.activeRelease,e=r.raw.pairedEntry;assert.deepEqual(e.displaced,[]);assert.deepEqual(e.added,[]);assert.equal(a.reason,v.reason);
 assert.equal(a.status,'unknown');assert.deepEqual(a.leads,[]);assert.equal(a.review.length,v.unhiddenRecords);assert.equal(hash(r.raw.retentionRanking),v.order);
 invalid.push({id:v.name,reason:a.reason,unhidden:a.review.length,unchanged:true,file:r.file,ms:r.ms,work:e.work.totalGraphWork});
}
const defaults=[];
for(const [i,path] of [join(legacy,'runs/a/download-normal/usual/series.json'),resolve('runs/b/pressure/usual/series.json')].entries()){
 const receipts=[];
 for(const engine of [archivedR4,process.cwd()]){
  const p=spawnSync(process.execPath,[join(engine,'src/cli.mjs'),'candidates','--series',path,'--output',join(out,'default'+i)],{windowsHide:true,encoding:'utf8',timeout:90000});
  assert.ok([0,2].includes(p.status));const c=JSON.parse(p.stdout),raw=await json(c.resultPath),md=await readFile(c.markdownPath);
  receipts.push({md:sha(md),selection:hash(raw.groups.flatMap(g=>g.instances.map(o=>o.nodeId))),absent:!raw.activeRelease&&!raw.pairedEntry&&!raw.retentionRanking});
 }
 assert.deepEqual(receipts[0],receipts[1]);defaults.push({file:path,receipts});
}
const tests=execFileSync('git',['ls-files','-z','--','test/*.test.mjs'],{windowsHide:true,encoding:'utf8'}).split('\0').filter(Boolean);
const suite={};for(const [kind,list] of [['focused',['test/four-seat-exchange.test.mjs','test/active-release.test.mjs','test/observation-capability.test.mjs','test/candidates.test.mjs']],['full',tests]]){
 const start=performance.now(),cmd=['--test','--test-reporter=tap','--test-concurrency=1',...list];
 const p=spawnSync(process.execPath,cmd,{windowsHide:true,encoding:'utf8',maxBuffer:64*1024**2,timeout:1200000});
 const text=p.stdout+'\n'+p.stderr,get=k=>Number(text.match(new RegExp('^# '+k+' (\\d+)','m'))?.[1]??-1);
 await writeFile(join(out,kind+'.tap'),text,{flag:'wx'});suite[kind]={tests:get('tests'),pass:get('pass'),fail:get('fail'),failures:[...text.matchAll(/^not ok \d+ - (.+)/gm)].map(x=>x[1].trim()),
  sha256:sha(text),ms:performance.now()-start};
}
const historical=(await json(join(legacy,'examples/active-drain/results.json'))).tests.full.failures;
assert.equal(suite.focused.fail,0);assert.deepEqual(suite.full.failures.toSorted(),historical.toSorted());
await save(join(out,'checks.json'),{invalid,defaults,suite});console.log(suite);
