// Secondary review only. Reuse the exact dynamic pages, never the patch replay or scoring key.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {root,read,digest,save} from '../../toolbox/lib.mjs';
import {selection} from './summary.mjs';

const base=join(root,'runs/rivals'),cases={};
for(const q of selection().selected){
  const index=read(join(base,q,'grade/index.json'));
  for(const [alias,{id,sha,initial}] of Object.entries(index)){
    const desk=join(base,'desks',id);
    if(read(join(desk,'meta.json')).arm!=='C')continue;
    const log=join(desk,'reads.jsonl'),final=join(desk,'answer.json'),before=join(desk,'initial.json');
    const reply=read(final);
    assert.equal(digest(final),sha);
    assert.equal(digest(before),initial.sha);
    assert.equal(digest(log),reply.log);
    const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
    const prediction=rows[rows.findIndex(r=>r.op==='lock')+1];
    assert.equal(prediction.op,'contrast');
    const page=join(base,'packets',q+'-'+alias+'.json');
    const {evidence}=read(page);
    const {observed,...after}=reply.answer;
    assert(!cases[alias]);
    cases[alias]={q,before:read(before).answer,plan:prediction.a,evidence,observed,after};
  }
}
assert.equal(Object.keys(cases).length,6);
save(join(base,'predictions.json'),cases);
