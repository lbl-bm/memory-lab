import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile,link} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
const [output,rawArg='runs/accepted-a']=process.argv.slice(2),out=resolve(output),base=resolve(rawArg);
await mkdir(out);const json=async f=>JSON.parse(await readFile(f));
const old=resolve('../memory-lab-action-attribution/configs/r14-engines/r4/src/cli.mjs'),current=resolve('src/cli.mjs');
async function cli(tool,series,dest,rank,pair){
  const args=[tool,'candidates','--series',series,'--output',dest];if(rank)args.push('--rank-retention');if(pair)args.push('--local-reference',pair);
  const p=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,timeout:110000});assert.ok([0,2].includes(p.status),p.stderr);
  const m=JSON.parse(p.stdout),report=await json(m.resultPath),{resources,...semantic}=report;
  return {semantic:sha(JSON.stringify(semantic)),ranking:report.retentionRanking?sha(JSON.stringify(report.retentionRanking)):null,
    markdown:sha(await readFile(m.markdownPath)),reason:report.pairedWorkflow?.reason??null,status:report.pairedWorkflow?.status??null,exit:p.status};
}
const defaults=[];
for(const id of ['S3','Q3','Q6'])for(const rank of [false,true]){
  const series=join(base,id,'usual/series.json'),a=await cli(old,series,join(out,id+rank+'-r4'),rank),b=await cli(current,series,join(out,id+rank+'-r15'),rank);
  defaults.push({id,rank,identical:JSON.stringify(a)===JSON.stringify(b),r4:a,r15:b});
}
await save(join(out,'defaults.json'),defaults);
const guards=[],src=join(base,'S3');
for(const kind of ['missing-proof','stale-epoch','unreviewed-source','dropped-row','wrong-owner','stale-digest']){
  const work=join(out,kind);await mkdir(work);const pair=await json(join(src,'pair.json'));
  for(const arm of ['usual','reference']){
    const folder=join(work,arm);await mkdir(folder);
    const receipt=await json(join(src,arm,'capture.json'));
    for(const name of Object.keys(receipt.files)){
      if(name==='oracle.json')continue;
      if(arm!=='reference'||name!=='local.json'){await link(join(src,arm,name),join(folder,name));continue;}
      const l=await json(join(src,arm,name));
      if(kind==='missing-proof')delete l.observer;
      if(kind==='stale-epoch')l.observer.epoch+='-stale';
      if(kind==='unreviewed-source')l.observer.source.program='0'.repeat(64);
      if(kind==='dropped-row'||kind==='wrong-owner'){
        const page=l.stages[1].before[0];if(kind==='dropped-row')page.rows=[];else page.observation.owner++;
        let prior=null;for(const stage of l.stages){stage.prior=prior;const {digest,...frame}=stage;stage.digest=sha(JSON.stringify(frame));prior=stage.digest;}l.finalDigest=prior;
      }
      if(kind==='stale-digest')l.observer.token+='stale';
      await save(join(folder,name),l);if(kind!=='stale-digest')pair.arms.reference.localSha256=sha(await readFile(join(folder,name)));
    }
  }
  const file=join(work,'pair.json');await save(file,pair);const series=join(work,'usual/series.json');
  const a=await cli(current,series,join(work,'cli'),true,file),r4=defaults.find(x=>x.id==='S3'&&x.rank).r4;
  guards.push({kind,status:a.status,reason:a.reason,reverted:a.ranking===r4.ranking});assert.equal(a.status,'unknown');assert.equal(a.ranking,r4.ranking);
}
await save(join(out,'guards.json'),guards);
const testFiles=spawnSync('git',['ls-files','test/*.test.mjs'],{encoding:'utf8',windowsHide:true}).stdout.trim().split(/\r?\n/);
const suite=spawnSync(process.execPath,['--test','--test-concurrency=1','--test-reporter=tap',...testFiles],{encoding:'utf8',windowsHide:true,timeout:300000,maxBuffer:64*1024**2});
const log=(suite.stdout??'')+'\n'+(suite.stderr??'');await writeFile(join(out,'full.tap'),log,{flag:'wx'});
const number=k=>Number(log.match(new RegExp('^# '+k+' (\\d+)','m'))?.[1]??NaN);
await save(join(out,'suite.json'),{exit:suite.status,files:testFiles.length,tests:number('tests'),pass:number('pass'),fail:number('fail'),failures:log.split(/\r?\n/).filter(x=>x.startsWith('not ok ')),error:suite.error?.message});
console.log(defaults.map(x=>x.identical),guards.map(x=>x.reason),suite.status,number('pass'),number('fail'));
