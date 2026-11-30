import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
const plan = JSON.parse(await readFile(new URL('./plan.json',import.meta.url)));
const file = resolve(process.argv[2] ?? 'runs/review-assets/jquery-3.7.1.min.js');
await mkdir(dirname(file),{recursive:true});
let bytes;
try { bytes = await readFile(file); } catch(e) {
  if(e.code !== 'ENOENT') throw e;
  const res = await fetch(plan.library.url,{signal:AbortSignal.timeout(45000)});
  if(!res.ok) throw Error('Library fetch failed: ' + res.status);
  bytes = Buffer.from(await res.arrayBuffer());
  if ('sha256-'+createHash('sha256').update(bytes).digest('base64') !== plan.library.integrity) throw Error('Library hash mismatch');
  await writeFile(file,bytes,{flag:'wx'});
}
if ('sha256-'+createHash('sha256').update(bytes).digest('base64') !== plan.library.integrity) throw Error('Cached library hash mismatch');
console.log(plan.library.name,plan.library.version,plan.library.integrity);
