import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const [engArg,outArg,parent='runs']=process.argv.slice(2);
if(!engArg||!outArg)throw Error('Usage: latency.mjs ARCHIVED_ENGINES NEW_OUTPUT [CAPTURE_PARENT]');
const out=resolve(outArg),eng=resolve(engArg),sha=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out);const rows=[];
for(const name of ['r9-primary','r9-repeat']){
 const base=resolve(parent,name),freeze=JSON.parse(await readFile(join(base,'freeze.json')));
 for(const id of ['Q2','Q3','B2','B3','E2'])for(const horizon of ['prefix','full']){
  const dir=join(base,id),series=join(dir,horizon+'.json'),spec=freeze.cases.find(c=>c.id===id),points=JSON.parse(await readFile(series)).points;
  async function check(){for(const f of [horizon+'.json',...points.map(p=>p.path)])assert.equal(sha(await readFile(join(dir,f))),spec.files[f]);}
  await check();const row={name,id,horizon};
  for(const method of name.endsWith('repeat')?['r9','r8','r4']:['r4','r8','r9']){
   const args=[join(eng,method,'src/cli.mjs'),'candidates','--rank-retention','--series',series,'--output',join(out,name,id,horizon,method)];
   if(method==='r8')args.push('--offline-paths');if(method==='r9')args.push('--member-turnover');
   const start=performance.now(),p=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,timeout:120000});
   const ms=Math.round(performance.now()-start);assert.ok([0,2].includes(p.status),String(p.stderr));const env=JSON.parse(p.stdout);
   const result=JSON.parse(await readFile(env.resultPath)),o=result.retentionRanking.offlinePaths;
   row[method]={ms,workerMs:result.resources.elapsedMs,rssKiB:result.resources.maxRssKiB,literalEdges:result.completeness.examinedEdges,
    replaySlots:o?.examinedSlots??0,indexBytes:o?.indexBytes??0,membershipIds:o?.turnover?.identityEntries??0,additionalReads:o?o.stageReads-o.sharedReads:0};
  }
  await check();rows.push(row);
 }
}
await writeFile(join(out,'results.json'),JSON.stringify(rows,null,2)+'\n',{flag:'wx'});console.log('serial comparisons',rows.length);
