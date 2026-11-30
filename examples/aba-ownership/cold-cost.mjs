import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {sha,save} from '../paired-lifecycle/collect.mjs';
const [destination='runs/r16-isolated-cost',input='runs']=process.argv.slice(2),out=resolve(destination);
await mkdir(out,{recursive:true});
const engines={r4:resolve('../memory-lab-action-attribution/configs/r14-engines/r4/src/cli.mjs'),r16:resolve('src/cli.mjs')};
const names=['r4','strict','diagnostic'],rows=[];
for(const rep of ['a','b']){
  const lock=JSON.parse(await readFile('examples/aba-ownership/frozen-'+rep+'.json'));
  for(const [i,c] of lock.rows.entries()){
    const series=resolve(input,'r16-'+rep,c.name,'series.json'),seriesHash=sha(await readFile(series));
    assert.equal(seriesHash,c.files['series.json']);
    const offset=(i+(rep==='b'?1:0))%3,order=[...names.slice(offset),...names.slice(0,offset)];
    const row={rep,id:c.name,seriesHash,order,methods:{}};rows.push(row);
    for(const m of order){
      const argv=[engines[m==='r4'?'r4':'r16'],'candidates','--rank-retention','--series',series,'--output',join(out,rep+'-'+c.name,m)];
      if(m!=='r4')argv.push('--aba-ownership');if(m==='diagnostic')argv.push('--aba-traversal-diagnostic');
      const start=performance.now(),p=spawnSync(process.execPath,argv,{encoding:'utf8',windowsHide:true,timeout:90000});
      const processMs=Math.round(performance.now()-start);assert.ok([0,2].includes(p.status),p.stderr||p.stdout);
      const json=JSON.parse(p.stdout),report=JSON.parse(await readFile(json.resultPath)),proof=report.abaOwnership;
      row.methods[m]={processMs,workerMs:report.resources.elapsedMs,workerPeakKiB:report.resources.maxRssKiB,exit:p.status,
        conservativeSha256:sha(Buffer.from(JSON.stringify(report.retentionRanking))),added:proof?.challenger.added??[],
        coldRecordCeiling:proof?.work.coldRecordCeiling??null,reason:proof?.reason??null};
    }
    console.log(rep,c.name);
  }
}
await save(join(out,'results.json'),{scope:'Fresh processes, one invocation at a time after scoring, rotated method order. OS cache is not flushed. R4 and both R16 modes use identical local input bytes.',rows});
