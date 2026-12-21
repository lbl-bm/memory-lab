import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { randomBytes, randomInt } from 'node:crypto';
import { join } from 'node:path';
import { digest, read, save } from '../../toolbox/lib.mjs';
import { base,budget,seal,ticket } from './study.mjs';

// All answers must be sealed before the role that knows the key gets the claims.
const dir=join(base,'grade');
const prepared={},index={};
for (const q of process.argv.slice(2)) {
  assert(/^Q[1-3]$/.test(q));
  const {sha,judging,deck}=read(join(base,'admit',q+'.json'));
  assert.equal(seal(q).sha,sha);
  const priv=join(base,q,'private');
  const hash=['key.json','selection.json','old.json','fixed.json'].map(f=>digest(join(priv,f)));
  assert.deepEqual(hash,judging.slice(0,4));
  assert.equal(deck.length,budget.arms.length*budget.repeats);
  const queue=deck.slice(), claims={};
  while (queue.length) {
    const [id]=queue.splice(randomInt(queue.length),1);
    const alias=q+'-'+randomBytes(4).toString('hex');
    const f=join(ticket(id),'submission.json'),declined=join(ticket(id),'no-submission.json');
    assert(existsSync(f)||existsSync(declined),'Pending '+id);
    const reply=existsSync(f)?read(f):null;
    index[alias]={id,sha:digest(reply?f:declined)};
    const scrub=s=>String(s??'').replace(/memory\s*lab|memlab|memsafe|toolbox|探针|probe|heap|静态扫描/gi,'[…]');
    claims[alias]=(reply?.answer.top??[]).map(item=>Object.fromEntries(
      ['file','line','target','holder','edge','reason'].map(k=>[k,scrub(item[k])])));
  }
  prepared[q]=claims;
}
mkdirSync(dir);
save(join(dir,'index.json'),index);
for (const [q,claims] of Object.entries(prepared)) save(join(dir,q+'-claims.json'),claims);
