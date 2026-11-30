import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const out=resolve(process.argv[2]);await mkdir(out);
const plan=JSON.parse(await readFile(new URL('plan.json',import.meta.url)));
const rows=[];
for(const [method,ref] of Object.entries({r4:plan.r4,r7:plan.r7,r8:'9368183fda802cbfd2bbff56af3f3a2d6d927fbb'})){
  const dir=join(out,method);await mkdir(dir);
  const pack=spawnSync('git',['archive','--format=tar',ref],{maxBuffer:128*1024**2,windowsHide:true});
  assert.equal(pack.status,0,String(pack.stderr));const untar=spawnSync('tar',['-xf','-','-C',dir],{input:pack.stdout,windowsHide:true});assert.equal(untar.status,0);
  const args=['--test','--test-reporter=tap','--test-concurrency=1','test/candidate-paths.test.mjs','test/rxjs-lineage.test.mjs'];
  const p=spawnSync(process.execPath,args,{cwd:dir,encoding:'utf8',maxBuffer:16*1024**2,windowsHide:true});
  await writeFile(join(out,method+'.tap'),p.stdout+p.stderr,{flag:'wx'});
  const failed=p.stdout.split(/\r?\n/).filter(l=>l.startsWith('not ok')).map(l=>l.replace(/^not ok \d+ - /,''));
  rows.push({method,ref,exit:p.status,failed,missingScript:p.stdout.includes('MODULE_NOT_FOUND'),
    incompleteInsteadOfFound:p.stdout.includes("'incomplete'")&&p.stdout.includes("'path-found'")});
}
await writeFile(join(out,'results.json'),JSON.stringify(rows,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(rows));
