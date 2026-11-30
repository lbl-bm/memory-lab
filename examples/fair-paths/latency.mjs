import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {digest} from './score.mjs';
const [outArg,archives='runs/eval-fresh',inputs='runs']=process.argv.slice(2);
if(!outArg)throw Error('Usage: latency.mjs NEW_OUTPUT [STOCK_ARCHIVES] [CAPTURE_PARENT]');
const out=resolve(outArg);await mkdir(out);
const results=[];
for(const name of ['r10-primary','r10-repeat'])for(const id of ['D0','D3','H2']){
  const methods=name.endsWith('primary')?['r4','r10','r10','r4']:['r10','r4','r4','r10'];
  const series=resolve(inputs,name,id,'series.json'),hash=digest(await readFile(series));
  for(const [i,method] of methods.entries()){
    const cli=resolve(archives,method,'src/cli.mjs');
    const args=[cli,'candidates','--rank-retention','--series',series,'--output',join(out,name,id,String(i))], start=performance.now();
    const p=spawnSync(process.execPath,args,{windowsHide:true,timeout:120000,encoding:'utf8'});
    const wallMs=Math.round(performance.now()-start);
    assert.ok([0,2].includes(p.status),p.stderr);
    const env=JSON.parse(p.stdout),r=JSON.parse(await readFile(env.resultPath,'utf8'));
    results.push({name,id,method,order:i,seriesSha256:hash,exit:p.status,wallMs,workerMs:r.resources.elapsedMs,maxRssKiB:r.resources.maxRssKiB,
      edges:r.completeness.examinedEdges,args});
  }
}
await writeFile(join(out,'results.json'),JSON.stringify(results,null,2)+'\n',{flag:'wx'});
console.log('serial invocations',results.length);
