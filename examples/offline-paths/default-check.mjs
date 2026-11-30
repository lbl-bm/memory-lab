import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
const [archiveArg,outArg,fresh='runs']=process.argv.slice(2);
if(!archiveArg||!outArg)throw Error('Usage: default-check.mjs ARCHIVED_ENGINES NEW_OUT [FRESH_PARENT]');
const archive=resolve(archiveArg),out=resolve(outArg),digest=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out);
const rows=[];
for(const [caseId,series] of [['frame',join(fresh,'r8-primary','A1','series.json')],['vue',join(fresh,'r8-repeat','V4','series.json')],
  ['historical-browser','../memory-lab-browser-retention-witness/runs/browser-witness/C01/series.json']]){
  const row={caseId};
  for(const method of ['r4','default']){
    const args=[join(archive,method,'src/cli.mjs'),'candidates','--series',resolve(series),'--output',join(out,caseId,method)];
    const p=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,timeout:120000});
    assert.ok([0,2].includes(p.status),String(p.stderr));
    const env=JSON.parse(p.stdout),r=JSON.parse(await readFile(env.resultPath,'utf8'));assert.equal(r.retentionRanking,undefined);
    delete r.resources;
    row[method]={exit:p.status,semanticJSON:digest(JSON.stringify(r)),markdown:digest(await readFile(env.markdownPath)),args};
  }
  row.sameJSON=row.r4.semanticJSON===row.default.semanticJSON;
  row.sameMarkdown=row.r4.markdown===row.default.markdown;
  rows.push(row);
}
await writeFile(join(out,'results.json'),JSON.stringify(rows,null,2)+'\n',{flag:'wx'});
console.log(rows.map(r=>[r.caseId,r.sameJSON,r.sameMarkdown]));
