import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {save,sha} from '../paired-lifecycle/collect.mjs';
const [root='runs',output='examples/batch-retention/inputs.json']=process.argv.slice(2);
export async function hashFile(path){const h=createHash('sha256');for await(const x of createReadStream(path))h.update(x);return h.digest('hex');}
const rows=[];
for(const rep of ['a','b']){
  const caps=JSON.parse(await readFile(join(root,rep,'captures.json')));assert.equal(caps.length,18);
  for(const c of caps){
    const dir=join(root,rep,c.id),files={...c.manifest};
    for(const [f,d] of Object.entries(files))assert.equal(await hashFile(join(dir,f)),d);
    files['capture.json']=await hashFile(join(dir,'capture.json'));
    rows.push({rep,id:c.id,family:c.family,mode:c.mode,positive:c.positive,files});
  }
}
assert.equal(new Set(rows.map(r=>r.rep+'/'+r.id)).size,36);
await save(resolve(output),{source:'01a5538346f0cc3844360cd892168fa75502c4d9',plan:'0fef2b0',planSha:sha(await readFile(new URL('plan.json',import.meta.url))),rows});
console.log(rows.length,'windows',rows.length*7,'physical heaps');
