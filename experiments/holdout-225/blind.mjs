import assert from 'node:assert/strict';
import {randomBytes,randomInt} from 'node:crypto';
import {join} from 'node:path';
import {mkdirSync} from 'node:fs';
import {question,budget,ticket,ablation,refutation,pilot} from './lib.mjs';
import {verifyPair,charge} from '../ablation/record.mjs';
import {digest,read,save} from '../../toolbox/lib.mjs';
import {text} from '../agent-blind/study.mjs';

const base=question(process.argv[2]);
const target=pilot?join(base,'pilot'):base;
const deck=read(join(target,'deck.json'));
assert.equal(new Set(deck).size,(pilot?1:budget.arms.length)*budget.repeats);
const index={},claims={};
while(deck.length) {
  const [id]=deck.splice(randomInt(deck.length),1),dir=ticket(id);
  const f=join(dir,'answer.json'),log=join(dir,'reads.jsonl');
  const reply=read(f),meta=read(join(dir,'meta.json'));
  const rows=text(log).trim().split('\n').map(s=>JSON.parse(s));
  assert.equal(meta.q,process.argv[2]);
  assert.equal(reply.log,digest(log));
  assert.equal(meta.source,digest(join(base,'sources.json')));
  assert(rows.length<=budget.reads && rows.reduce((n,x)=>n+x.bytes,0)<=budget.bytes);
  assert(reply.bytes<=budget.submission && reply.answer.top.length<=3);
  assert.equal(!!meta.pilot,pilot);
  assert(Math.abs((reply.at-rows[0].at+charge(meta,rows,refutation))-reply.ms)<1000);
  const alias=randomBytes(5).toString('hex');
  index[alias]={id,sha:digest(f)};
  const hide=s=>String(s??'').replace(/(?:memory\s*lab|memlab|probe|heap|trace|@[\d]{4,}|工具|探针|堆快照)/gi,'[…]');
  function claim({answer}){
    const top=answer.top.map(t=>Object.fromEntries(['file','line','target','holder','edge','reason']
      .map(key=>[key,hide(t[key])])));
    return ablation?{top,decision:answer.decision,plan:hide(answer.plan)}:top;
  }
  claims[alias]=claim(reply);
  if(ablation){
    const {initial,sha}=verifyPair(dir,budget,undefined,refutation);
    const other=randomBytes(5).toString('hex');
    index[alias].initial={alias:other,sha};
    claims[other]=claim(initial);
  }
}
const parent=join(target,'grade');
mkdirSync(parent);save(join(parent,'index.json'),index);
save(join(parent,'claims.json'),ablation?Object.fromEntries(Object.entries(claims).sort(([a],[b])=>a.localeCompare(b))):claims);
