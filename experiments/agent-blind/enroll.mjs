import { randomBytes, randomInt } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { digest, directory, portable, save } from '../../toolbox/lib.mjs';
import { compare } from '../../toolbox/review.mjs';
import { project } from '../../toolbox/run.mjs';
import { base, budget, config, release, run, seal, ticket, valid } from './study.mjs';

const q=valid(process.argv[2],/^Q[1-3]$/);
const priv=join(base,q,'private');
const jp=version=>project(join(priv,version+'.json'));
const p=project(config(q));
assert(!(await import(pathToFileURL(p.scenario))).subject,'Public subject');
const start=directory(join(base,'admit'),q+'-');
const h=()=>['key.json','selection.json','old.json','fixed.json'].map(f=>digest(join(priv,f))).concat(digest(jp('old').scenario));
const inputs=seal(q),judging=h();
save(join(start,'seal.json'),{inputs,judging});
const rows=[],batches=[];
const profiles=new Set(),isolates=new Set();
async function capture(kind,mode,round) {
  const {dir,r}=await run(kind==='public'?p:jp(kind),mode,start);
  assert(!profiles.has(r.profile) && !isolates.has(r.isolate));
  profiles.add(r.profile); isolates.add(r.isolate);
  if (kind==='public') assert.equal(r.facts.length,0);
  const ok=kind==='public'?r.peer==='checked':release(r,kind==='old'?3:0);
  rows.push({round,kind,mode,file:basename(dir),sha:digest(join(dir,'session.json')),ok});
  save(join(start,'row-'+rows.length+'.json'),rows.at(-1));
  console.log(q,kind,mode,round,ok,r.elapsedMs);
  return {dir,r,ok};
}
for (let i=1;i<=budget.repeats;i++) {
  const a=await capture('old','baseline',i), b=await capture('fixed','baseline',i);
  const check=compare(a.r,b.r);
  assert(a.ok && b.ok && !check.reasons.length,'Ineligible: '+check.reasons.join(','));
  const c=await capture('public','heap',i);
  assert(c.ok && a.r.baselineHash===c.r.baselineHash);
  assert.deepEqual(a.r.behavior,c.r.behavior);
  batches.push(portable(relative(base,c.dir)));
}
for (const kind of ['old','fixed']) {
  try {await capture(kind,'probe',1);}
  catch(e) {save(join(start,'failed-'+kind+'.json'),{error:String(e)}); console.log(kind,'probe failed');}
}
assert.deepEqual(h(),judging);assert.deepEqual(seal(q),inputs);
const deck=[];
for (const [i,session] of batches.entries()) {
  const arms=budget.arms.slice();
  while (arms.length) {
    const [arm]=arms.splice(randomInt(arms.length),1);
    const id=randomBytes(6).toString('hex');
    mkdirSync(ticket(id),{recursive:true});
    save(join(ticket(id),'meta.json'),{q,round:i+1,session,arm,input:inputs.sha});
    deck.push(id);
  }
}
save(join(base,'admit',q+'.json'),{start:basename(start),judging,sha:inputs.sha,rows,deck});
console.log('Sealed',q,deck.join(' '));
