import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {score,digest,hash} from '../paired-lifecycle/score.mjs';
export {score,digest,hash};
export const home=dirname(fileURLToPath(import.meta.url)),root=resolve(home,'../..');
export const prior=resolve(root,'../memory-lab-local-release'),historical=resolve(root,'../memory-lab-paired-entry');
export const json=async f=>JSON.parse(await readFile(f,'utf8'));
export const save=(f,x)=>writeFile(f,JSON.stringify(x,null,2)+'\n',{flag:'wx'});
export const refs={r4:'bf4010cbd2e2352be84d0b52c4109aa41fa093e5',r11:'1a819e9fd152c6f7bb0a62748b73bde90e746312',r13:'b627dece9a218b49b0535ec2597e22d8bcdf623c',r14:'3a6990cc61742f7e4538e1286660b02b4cd1f4a4'};
export async function engines(dir){
  await mkdir(dir,{recursive:true});
  for(const [name,ref] of Object.entries(refs)){
    const dest=join(dir,name);await mkdir(dest);
    const a=spawnSync('git',['archive','--format=tar',ref,'--','src','package.json'],{cwd:root,maxBuffer:16*1024**2,windowsHide:true});
    assert.equal(a.status,0,String(a.stderr));
    const unpack=spawnSync('tar',['-xf','-','-C',dest],{input:a.stdout,windowsHide:true});assert.equal(unpack.status,0);
  }
  for(const name of Object.keys(refs)){
    const check=spawnSync(process.execPath,['--input-type=module','-e',"await import('./src/runner.mjs')"],{cwd:join(dir,name),encoding:'utf8',windowsHide:true});
    assert.equal(check.status,0,'Archive must inherit locked dependencies from the R14 worktree: '+check.stderr);
  }
  await save(join(dir,'refs.json'),refs);
}
export async function call(eng,method,series,pair,out,ranked=true,full=false){
  const argv=[join(eng,method,'src/cli.mjs'),'candidates',...(ranked?['--rank-retention']:[]),'--series',series,'--output',out];
  if(pair)argv.push(method==='r11'||full?'--paired-workflow':'--local-reference',pair);
  const start=performance.now(),p=spawnSync(process.execPath,argv,{cwd:root,encoding:'utf8',windowsHide:true,maxBuffer:8*1024**2,timeout:110000});
  const ms=Math.round(performance.now()-start);await save(out+'-invocation.json',{argv,ms,code:p.status,error:p.error?.message});
  if(![0,2].includes(p.status))return {status:'process-failed',exit:p.status,ms,error:p.error?.message??p.stderr};
  try {const msg=JSON.parse(p.stdout),markdown=await readFile(msg.markdownPath,'utf8');
    return {status:'produced',exit:p.status,ms,report:await json(msg.resultPath),markdown,markdownHash:digest(markdown)};
  }catch(e){return {status:'no-output',ms,exit:p.status,error:e.message};}
}
export async function verifyFiles(dir,files){
  for(const [k,h] of Object.entries(files))assert.equal(digest(await readFile(join(dir,k))),h,k);
}
export async function oldFull(rep,id){
  const inv=await json(join(prior,'runs/r13-local/verified/score-'+rep,id,'r11-invocation.json'));
  const full=inv.argv[inv.argv.indexOf('--paired-workflow')+1],p=await json(full),base=dirname(full);
  for(const arm of Object.values(p.arms)){
    assert.equal(digest(await readFile(join(base,arm.protocol))),arm.protocolSha256);
    assert.equal(digest(await readFile(join(base,arm.series))),arm.seriesSha256);
    const s=await json(join(base,arm.series)),ready=(await json(join(base,arm.protocol))).ready;
    for(const t of [...s.listenerInventory.checkpoints.map((v,i)=>({...v,path:s.points[i].path})),ready])
      assert.equal(digest(await readFile(join(dirname(join(base,arm.series)),t.path))),t.snapshotSha256);
  }
  return full;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))await engines(resolve(process.argv[2]));
