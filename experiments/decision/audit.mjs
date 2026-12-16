// Only previously sealed, public calibration inputs are eligible. Do not recover other heaps.
import { readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { file, read, hash } from '../../src/experiment/io.mjs';
import { validate } from './protocol.mjs';

const root = file('runs');
const dirs = existsSync(root) ? readdirSync(root, {withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name) : [];
const batches = [];
for (const [prefix,path] of [['triplets-','triplet'],['provider-','provider-transfer']]) {
  const doc = read(file('experiments/'+path+'/results.json'));
  const found = dirs.find(d=>d.startsWith(prefix) && existsSync(join(root,d,'labels.json')) &&
    hash(join(root,d,'labels.json'))===doc.seal.sha256);
  for (const row of doc.results) {
    const id = {slot:'P02',shared:'P01',provider:'P03'}[row.kind];
    const dir = found && join(root,found,row.id);
    const checked = row.heaps.map(h=>{
      if (!dir || !existsSync(dir)) return 'missing';
      const candidates = readdirSync(dir,{withFileTypes:true}).filter(x=>x.isFile() && x.name.endsWith('.heapsnapshot') &&
        x.name.startsWith(h.phase) && statSync(join(dir,x.name)).size===h.bytes);
      return candidates.some(x=>hash(join(dir,x.name))===h.sha256) ? 'verified' : 'missing-or-changed';
    });
    batches.push({id,mode:row.mode,build:row.arm,checked,expected:row.heaps});
  }
}
console.log(JSON.stringify({ ...validate(), batches, verified:batches.flatMap(x=>x.checked).filter(s=>s==='verified').length,
  scope:'Sealed Node/jsdom triplets only. No attested browser runs.' }, null,2));
