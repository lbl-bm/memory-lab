import {randomBytes,randomInt} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {read,save,digest} from '../../toolbox/lib.mjs';
import {base,budget,ticket} from './lib.mjs';
const input=process.argv.slice(2);
assert.equal(new Set(input).size,budget.repeats);
const deck=[];
for(const [i,prefetch] of input.entries()){
  const dir=join(base,'runs',prefetch);
  const x=read(join(dir,'outcome.json'));
  assert(x.ok&&x.kind==='mem'&&x.arm==='before'&&x.catalog.length);
  const r=read(join(dir,x.session,'session.json'));
  assert(r.facts.length===0&&r.heap.version===budget.memlab&&r.chrome===budget.chrome);
  assert.equal(x.hash,read(join(base,'before/receipt.json')).hashes.js);
  const prepay=r.project.preparationMs+r.browserMs+r.heap.defaultMs;
  const arms=budget.arms.slice();
  while(arms.length){
    const [arm]=arms.splice(randomInt(arms.length),1);
    const id=randomBytes(6).toString('hex');
    mkdirSync(ticket(id),{recursive:true});
    save(join(ticket(id),'meta.json'),{id,round:i+1,arm,prefetch,session:x.session,receipt:x.sha,
      prepay:arm==='A'?0:prepay,source:digest(join(base,'sources.json'))});
    deck.push(id);
  }
}
save(join(base,'deck.json'),deck);
console.log(deck.join(' '));
