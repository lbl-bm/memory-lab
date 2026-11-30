import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const [enginesArg,outputArg,parent='runs']=process.argv.slice(2);
if(!enginesArg||!outputArg)throw Error('Usage: latency.mjs ARCHIVED_ENGINES NEW_OUT [FRESH_PARENT]');
const out=resolve(outputArg),engines=resolve(enginesArg),sha=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out);const rows=[];
for(const suffix of ['primary','repeat']){
  const name='r8-'+suffix,dir=resolve(parent,name),freeze=JSON.parse(await readFile(join(dir,'freeze.json')));
  for(const id of ['A1','A3','V1','V3','V4']){
    const spec=freeze.cases.find(c=>c.id===id),series=join(dir,id,'series.json');
    async function check(){for(const [f,h] of Object.entries(spec.files))if(f==='series.json'||f.endsWith('.heapsnapshot'))assert.equal(sha(await readFile(join(dir,id,f))),h);}
    await check();const row={name,id};
    for(const w of suffix==='primary'?['r4','r8']:['r8','r4']){
      const args=[join(engines,w,'src/cli.mjs'),'candidates','--rank-retention','--series',series,'--output',join(out,name,id,w)];
      if(w==='r8')args.push('--offline-paths');
      const t=performance.now(),p=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,timeout:120000});
      const ms=Math.round(performance.now()-t);assert.ok([0,2].includes(p.status),String(p.stderr));const env=JSON.parse(p.stdout);
      const result=JSON.parse(await readFile(env.resultPath));const o=result.retentionRanking.offlinePaths;
      row[w]={ms,workerMs:result.resources.elapsedMs,rssKiB:result.resources.maxRssKiB,slots:o?.examinedSlots??0,indexBytes:o?.indexBytes??0,
        extraReads:o?o.stageReads-o.sharedReads:0,literalEdges:result.completeness.examinedEdges};
    }
    await check();rows.push(row);
  }
}
await writeFile(join(out,'results.json'),JSON.stringify(rows,null,2)+'\n',{flag:'wx'});console.log(rows.map(r=>[r.name,r.id,r.r4.ms,r.r8.ms]));
