import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
export const root=fileURLToPath(new URL('../../',import.meta.url));
export const json=async p=>JSON.parse(await readFile(p,'utf8'));
export const save=(p,data)=>writeFile(p,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
export const plan=await json(new URL('plan.json',import.meta.url));
export async function engines(dest,ref){
 await mkdir(dest,{recursive:true});
 const refs={r4:plan.default,r11:plan.base,r12:ref};
 for(const [name,revision] of Object.entries(refs)){
  const dir=join(dest,name);await mkdir(dir);
  const archive=spawnSync('git',['archive','--format=tar',revision,'--','src','package.json'],{cwd:root,maxBuffer:16*1024**2,windowsHide:true});
  assert.equal(archive.status,0,String(archive.stderr));
  assert.equal(spawnSync('tar',['-xf','-','-C',dir],{input:archive.stdout,windowsHide:true}).status,0);
 }
 await save(join(dest,'refs.json'),refs);
}
export const histories={
 quality:'../memory-lab-retention-quality/runs',browser:'../memory-lab-browser-retention-witness/runs',
 review:'../memory-lab-registration-review/runs/isolated-action',dispatch:'../memory-lab-dispatch-witness/runs',
 r7:'../memory-lab-lifecycle-ranking/runs',r8:'../memory-lab-offline-retention-paths/runs',
 r9:'../memory-lab-retention-member-turnover/runs',r10:'../memory-lab-fair-path-scheduling/runs',
 r11:'../memory-lab-paired-lifecycle/runs/locked'};
