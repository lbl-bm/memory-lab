import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [outArg, split, freshArg = 'runs'] = process.argv.slice(2);
if (!outArg || !['review','dispatch'].includes(split)) throw Error('Usage: node clusters.mjs NEW_OUTPUT review|dispatch [FRESH_DATA_PARENT]');
const root=fileURLToPath(new URL('../../',import.meta.url)), out=resolve(outArg);
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const hash=b=>createHash('sha256').update(b).digest('hex');
const plan=await read(new URL('plan.json',import.meta.url));
const version=createRequire(import.meta.url)('memlab/package.json').version;
const result={version,unit:'default cluster representative endpoint and membership along a representative trace; no object rank',sets:[]};
await mkdir(out);
for(const name of [split+'-primary',split+'-repeat']){
  const folder=split==='review'?resolve(root,'../memory-lab-registration-review/runs/isolated-action',name):resolve(root,freshArg,name);
  const bytes=await readFile(join(folder,'freeze.json')), manifest=JSON.parse(bytes), digest=hash(bytes);
  if(split==='review')assert.equal(digest,plan.frozen[name]);
  const set={name,manifestSha256:digest,rows:[]};result.sets.push(set);await mkdir(join(out,name));
  for(const f of manifest.cases){
    const dir=join(folder,f.id),dest=join(out,name,f.id),row={id:f.id};
    set.rows.push(row);
    if(f.status!=='frozen'){row.run=f.status;continue;}
    await mkdir(dest);
    async function verify(){for(const file of f.triple)assert.equal(hash(await readFile(join(dir,file))),f.files[file]);}
    await verify();
    const argv=['--expose-gc','--max-old-space-size=2048',join(root,'src/memlab-worker.mjs'),...f.triple.map(v=>join(dir,v)),dest];
    const t=performance.now(),p=spawnSync(process.execPath,argv,{encoding:'utf8',timeout:180000,windowsHide:true,maxBuffer:8*1024**2});
    row.ms=Math.round(performance.now()-t);row.exit=p.status;
    await save(join(dest,'invocation.json'),{executable:process.execPath,argv,exit:p.status,ms:row.ms});
    if(p.status!==0){row.run=p.error?'could-not-complete':'process-failed';row.error=p.error?.message??p.stderr;}
    else try{
      const cs=await read(join(dest,'candidates.json')); assert.ok(Array.isArray(cs));
      const traces=cs.map(c=>Object.keys(c).filter(k=>/^\d+:/.test(k)).sort((a,b)=>parseInt(a)-parseInt(b))
        .map(k=>Number(/\]\([^)]+\)\s+@(\d+)\b/.exec(k)?.[1])||null));
      const labels=(await read(join(dir,'oracle.json'))).labels;
      row.run='produced';row.clusters=cs.length;
      row.targets=labels.map(id=>({id,
        endpoint:traces.some(t=>t.at(-1)===id)?'present':traces.every(t=>t.at(-1)!=null)?'absent-from-output':'unreadable-output',
        onTrace:traces.some(t=>t.includes(id))?true:traces.every(t=>t.length&&t.every(Boolean))?false:null}));
    }catch(e){row.run='no-usable-output';row.error=e.message;}
    await verify();
    console.log(name,f.id,row.run,row.clusters??'-');
  }
}
await save(join(out,'results.json'),result);
