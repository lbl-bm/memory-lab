import assert from 'node:assert/strict';
import {randomBytes,randomInt} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {files,digest,save,directory} from '../../toolbox/lib.mjs';
import {sources,text,checksum} from '../agent-blind/study.mjs';
import {verifyFreeze,budget,ticket,question} from './lib.mjs';
import {run} from './run.mjs';

verifyFreeze();
for(const q of process.argv.slice(2)){
  const base=question(q),pub=join(base,'public'),old=join(pub,'app'),deck=[];
  const brief=['scenario.md','scenario.mjs'].map(f=>text(join(pub,f))).join('\n');
  const inputs=files(pub).map(f=>[f,digest(join(pub,f))]);
  const source=join(base,'sources.json');
  save(source,{files:sources(old),brief,sha:checksum(inputs)});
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
