import assert from 'node:assert/strict';
import {randomBytes,randomInt} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {files,digest,read,save,directory} from '../../toolbox/lib.mjs';
import {sources,text,checksum} from '../agent-blind/study.mjs';
import {verifyFreeze,budget,ticket,question,refutation,pilot} from './lib.mjs';
import {run} from './run.mjs';

verifyFreeze();
for(const q of process.argv.slice(2)){
  const base=question(q),pub=join(base,'public'),old=join(pub,'app'),deck=[];
  const brief=['scenario.md','scenario.mjs'].map(f=>text(join(pub,f))).join('\n');
  const inputs=files(pub).map(f=>[f,digest(join(pub,f))]);
  const source=join(base,'sources.json');
  const material={files:sources(old),brief,sha:checksum(inputs)};
  const target=pilot?join(base,'pilot'):base;
  if(refutation&&!read(join(base,'admission.json')).negative&&!pilot){
    assert.deepEqual(read(source),material);
    const classification=read(join(base,'pilot/class.json'));
    assert.equal(classification.q,q);
    assert.equal(classification.source,digest(source));
  }else save(source,material);
  if(pilot){
    assert(!read(join(base,'admission.json')).negative);
    mkdirSync(target);
    for(let round=1;round<=budget.repeats;round++){
      const id=randomBytes(6).toString('hex');
      mkdirSync(ticket(id),{recursive:true});
      save(join(ticket(id),'meta.json'),{id,q,round,arm:'A',prepay:0,pilot:true,source:digest(source)});
      deck.push(id);
    }
    save(join(target,'deck.json'),deck);
    console.log(q,'pilot',deck.join(' '));
    continue;
  }
  for(let round=1;round<=budget.repeats;round++){
    const parent=directory(join(base,'runs'),'mem-');
    const {r,receipt:x}=await run({q,kind:'mem',parent});
    assert(x.ok&&x.catalog.length&&r.facts.length===0&&r.heap.version===budget.memlab&&r.chrome===budget.chrome);
    const cost=r.project.preparationMs+r.browserMs+r.heap.defaultMs;
    const arms=budget.arms.slice();
    while(arms.length){
      const [arm]=arms.splice(randomInt(arms.length),1),id=randomBytes(6).toString('hex');
      mkdirSync(ticket(id),{recursive:true});
      save(join(ticket(id),'meta.json'),{id,q,round,arm,prefetch:parent.split(/[\\/]/).at(-1),session:x.session,
        receipt:x.sha,prepay:arm==='A'?0:cost,source:digest(source)});
      deck.push(id);
    }
    console.log(q,round,cost,'ms');
  }
  save(join(base,'deck.json'),deck);
  console.log(q,deck.join(' '));
}
