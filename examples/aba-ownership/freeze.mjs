import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
const [root,out]=process.argv.slice(2),bytes=await readFile(join(root,'freeze.json')),manifest=JSON.parse(bytes);
const rows=[];
for(const r of manifest.receipts){
  const dir=join(root,r.name),receipt=await readFile(join(dir,'receipt.json'));const row={name:r.name,positive:r.positive,epochId:r.epochId,status:r.status,build:r.build,
    receipt:sha(receipt),files:r.files,error:r.error??null};rows.push(row);
  for(const [p,h] of Object.entries(r.files))if(sha(await readFile(resolve(dir,p)))!==h)throw Error('Hash mismatch in '+r.name+'/'+p);
}
await save(out,{rep:manifest.rep,planSha256:manifest.planSha256,rawManifest:sha(bytes),rows});
console.log(manifest.rep,rows.length,rows.filter(r=>r.status==='frozen').length);
