import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)),out=resolve(process.argv[2]);await mkdir(out);
const plan=JSON.parse(await readFile(new URL('plan.json',import.meta.url)));
const refs={r4:plan.r4,r7:plan.r7,r8:plan.r8,r9:'22bddc60f071fd6b5ec358b691d169b283117a9f'};
function run(dir,files){const p=spawnSync(process.execPath,['--test','--test-concurrency=1','--test-reporter=tap',...files],{encoding:'utf8',cwd:dir,windowsHide:true,maxBuffer:32*1024**2});
 const stdout=p.stdout??'',number=k=>Number(new RegExp('^# '+k+' (\\d+)$','m').exec(stdout)?.[1]);
 return {text:stdout+(p.stderr??''),result:{exit:p.status,tests:number('tests'),pass:number('pass'),fail:number('fail'),
  failures:stdout.split(/\r?\n/).filter(l=>l.startsWith('not ok')).map(l=>l.replace(/^not ok \d+ - /,'')),
  missingScript:stdout.includes('MODULE_NOT_FOUND'),incompleteInsteadOfFound:stdout.includes("'incomplete'")&&stdout.includes("'path-found'")}};}
const list=spawnSync('git',['ls-files','-z','--','test','*.test.mjs','*.test.js','*.test.cjs'],{cwd:root,encoding:'utf8',windowsHide:true}).stdout.split('\0').filter(f=>/\.(?:mjs|js|cjs)$/.test(f));
const full=run(root,list),focus=run(root,['test/member-turnover.test.mjs','test/offline-bound-path.test.mjs','test/retention-ranking.test.mjs']);
await writeFile(join(out,'full.tap'),full.text,{flag:'wx'});await writeFile(join(out,'focus.tap'),focus.text,{flag:'wx'});assert.equal(focus.result.exit,0);
const baselines={};for(const [method,ref] of Object.entries(refs)){
 const dir=join(out,method);await mkdir(dir);const pack=spawnSync('git',['archive','--format=tar',ref],{cwd:root,maxBuffer:128*1024**2,windowsHide:true});assert.equal(pack.status,0);
 const unpack=spawnSync('tar',['-xf','-','-C',dir],{input:pack.stdout,windowsHide:true});assert.equal(unpack.status,0);
 const p=run(dir,['test/candidate-paths.test.mjs','test/rxjs-lineage.test.mjs']);await writeFile(join(out,method+'.tap'),p.text,{flag:'wx'});baselines[method]=p.result;
}
const result={focus:focus.result,full:full.result,baselines};await writeFile(join(out,'results.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(result));
