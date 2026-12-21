import assert from 'node:assert/strict';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {digest,root,read,save,inside} from '../../toolbox/lib.mjs';
import {budget,text,valid} from '../agent-blind/study.mjs';
import {hash} from '../../src/config.mjs';

const q=valid(process.argv[2],/^(G1|V1)$/);
const base=join(root,'runs/holder-v2'),desk=join(base,'desks',q);
const pack=read(join(desk,'pack.json'));
const pub=join(base,q,'public');
assert.equal(pack.sha,hash(text(join(pub,q==='V1'?'scenario.md':'brief.txt'))+'\n'+text(join(pub,'scenario.mjs'))));
const src=inside(base,pack.relative);
const claims={},receipts=[];
for(const n of [1,2,3]) {
  const folder=join(desk,q+'-'+n);
  const answer=join(folder,'answer.json'),log=join(folder,'reads.jsonl');
  assert(existsSync(answer),'Awaiting answer');
  const {at,elapsed,within,answer:a,digest:sha}=read(answer);
  assert.equal(sha,digest(log));
  const rows=text(log).trim().split('\n').map(s=>JSON.parse(s));
  const bytes=rows.reduce((t,r)=>t+r.bytes,0);
  assert(rows.length<=budget.reads&&bytes<=budget.bytes&&at-rows[0].at===elapsed);
  assert.equal(within,elapsed<=budget.seconds*1000);
  const alias=digest(answer).slice(0,10);
  const sites=a.top.map(({file,line})=>{
    const found=pack.list.includes(file);
    if(!found||!Number.isInteger(line)||line<1)return null;
    const path=inside(src,file),statement=text(path).split('\n')[line-1];
    if(!statement?.trim())return null;
    return {file,line,fileHash:digest(path),lineHash:hash(statement)};
  });
  receipts.push({alias,within,elapsed,reads:rows.length,bytes,sites,log:sha,answer:digest(answer)});
  claims[alias]=a.top;
}
const key=join(base,q,'private/key.json');
save(join(desk,'sealed.json'),{q,publicBrief:pack.sha,sourceFiles:pack.list.length,key:digest(key),receipts});
save(join(desk,'claims.json'),claims);
console.log(q,receipts.map(r=>[r.alias,r.within,r.reads,r.bytes,r.sites.length]));
