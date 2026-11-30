import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const [archive,outArg,parent='runs']=process.argv.slice(2),out=resolve(outArg),eng=resolve(archive);await mkdir(out);
const cases=[['r7','--cleanup-opportunity','../memory-lab-lifecycle-ranking/runs/r7-primary/D01/series.json'],
 ['r8','--offline-paths','../memory-lab-offline-retention-paths/runs/r8-primary/V4/series.json'],['r8','--offline-paths',join(parent,'r9-primary','B2','full.json')]];
const sha=b=>createHash('sha256').update(b).digest('hex'),rows=[];
for(const [i,[base,flag,input]] of cases.entries()){
 const row={base,flag,input};
 for(const k of [base,'r9']){
  const p=spawnSync(process.execPath,[join(eng,k,'src/cli.mjs'),'candidates','--rank-retention',flag,'--series',resolve(input),'--output',join(out,String(i),k)],{encoding:'utf8',windowsHide:true,timeout:120000});
  assert.ok([0,2].includes(p.status),String(p.stderr));const env=JSON.parse(p.stdout),raw=JSON.parse(await readFile(env.resultPath));delete raw.resources;
  row[k]={exit:p.status,semanticJSON:sha(JSON.stringify(raw)),markdown:sha(await readFile(env.markdownPath))};
 }
 row.sameJSON=row[base].semanticJSON===row.r9.semanticJSON;row.sameMarkdown=row[base].markdown===row.r9.markdown;rows.push(row);
}
await writeFile(join(out,'results.json'),JSON.stringify(rows,null,2)+'\n',{flag:'wx'});console.log(rows.map(r=>[r.flag,r.sameJSON,r.sameMarkdown]));
