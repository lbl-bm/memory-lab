import {spawnSync} from 'node:child_process';
import {mkdir,writeFile,symlink,realpath} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../',import.meta.url));
const out=resolve(process.argv[2]);await mkdir(out);
const refs={r4:'bf4010cbd2e2352be84d0b52c4109aa41fa093e5',r11:'1a819e9fd152c6f7bb0a62748b73bde90e746312',r12:'6e094849fc1af69655e4df8c77336a7d703a0c4f'}, summaries={};
for(const [method,ref] of Object.entries(refs)){
  const dir=join(out,method);await mkdir(dir);
  const archive=spawnSync('git',['archive','--format=tar',ref],{cwd:root,maxBuffer:32*1024**2,windowsHide:true});
  assert.equal(archive.status,0,String(archive.stderr));
  assert.equal(spawnSync('tar',['-xf','-','-C',dir],{input:archive.stdout,windowsHide:true}).status,0);
  // A tracked test directly resolves the locked pnpm package under ../node_modules.
  await mkdir(join(dir,'runs'),{recursive:true});
  await symlink(await realpath(join(root,'node_modules')),join(dir,'node_modules'),'junction');
  // Explicit tracked test entry points avoid recursive discovery of ignored raw runs and archived test copies.
  const list=spawnSync('git',['ls-tree','-rz','--name-only',ref,'--','test'],{cwd:root,encoding:'utf8',windowsHide:true});
  const tests=list.stdout.split('\0').filter(p=>p.endsWith('.test.mjs'));
  const p=spawnSync(process.execPath,['--test','--test-concurrency=1','--test-reporter=tap',...tests],{cwd:dir,encoding:'utf8',timeout:240000,maxBuffer:32*1024**2,windowsHide:true});
  const output=p.stdout+'\n'+p.stderr;
  await writeFile(join(out,method+'.tap'),output,{flag:'wx'});
  const total=k=>Number(output.match(new RegExp('^# '+k+' (\\d+)','m'))?.[1]??NaN);
  summaries[method]={ref,trackedTestFiles:tests.length,exit:p.status,tests:total('tests'),pass:total('pass'),fail:total('fail'),skipped:total('skipped'),cancelled:total('cancelled'),
    failures:output.split(/\r?\n/).filter(x=>x.startsWith('not ok ')),diagnostics:output.split(/\r?\n/).filter(x=>/ERR_MODULE_NOT_FOUND|Cannot find module|actual: 'incomplete'/.test(x)).slice(0,6)};
}
await writeFile(join(out,'results.json'),JSON.stringify(summaries,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(summaries));
