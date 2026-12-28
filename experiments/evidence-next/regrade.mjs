import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {root,read,save,digest} from '../../toolbox/lib.mjs';
import {base,here as study,operation,question,joint,ablation} from '../holdout-225/lib.mjs';

const dir=operation?base:join(root,'runs/evidence-next');
const here=operation?study:import.meta.dirname;
const levels=['none','other','path','exact'];
const prior=join(here,'../holdout-225/results.json');
const id=process.argv[2];
const next=operation||id==='H1';
const questions=next?[id]:['T1','E1','X1'];
const grade=join(operation?question(id,{archive:true}):join(dir,'H1'),'grade');
const source=read(next?join(grade,'votes.json'):join(dir,'source-votes.json'));
const evidence=read(next?join(grade,'evidence.json'):join(dir,'evidence-votes.json'));
const result={protocol:digest(join(here,'protocol.md')),previous:next?undefined:digest(prior),reviews:[]};
for(const q of questions){
  const old=next?null:read(prior).studies.find(s=>s.id===q).records;
  const ids=next?Object.keys(read(join(grade,'index.json'))):old.map(x=>x.alias);
  const src=next?source:source[q],ev=next?evidence:evidence[q];
  const pairs=ablation?read(join(grade,'index.json')):null;
  assert.deepEqual(Object.keys(ev).sort(),ids.toSorted());
  assert.deepEqual(Object.keys(src).sort(),(ablation?ids.flatMap(a=>[a,pairs[a].initial.alias]):ids).toSorted());
  const audit={};
  for(const alias of ids){
    const packet=join(dir,'packets',q+'-'+alias+'.json');
    const {candidates,evidence:pages}=read(packet);
    const {rank,peerBlame,why}=src[alias],{level,overclaim,why:review}=ev[alias];
    assert(levels.includes(level)&&typeof overclaim==='boolean');
    assert(typeof peerBlame==='boolean'&&why&&review);
    assert(rank===null||Number.isInteger(rank)&&rank>=1&&rank<=candidates.length);
    if(!pages.length)assert.equal(level,'none');
    const proof=level==='exact';
    let basis;
    if(proof&&joint){
      const {op,member}=ev[alias];
      assert(['trace','check'].includes(op)&&[0,1].includes(member),'Exact requires one operation and member');
      basis={op,member};
    }
    audit[alias]={proof,review,...basis};
    const record=old?.find(x=>x.alias===alias);
    result.reviews.push({q,alias,packet:digest(packet),rank,peerBlame,why,level,overclaim,review,...basis,
      before:ablation?src[pairs[alias].initial.alias]:undefined,clear:ablation?src[alias].clear:undefined,
      sameLocation:record?rank===record.rank&&peerBlame===record.peerBlame:undefined,
      sameProof:record?proof===record.proof:undefined});
  }
  const file=join(grade,'audit.json');
  if(operation&&existsSync(file))assert.deepEqual(read(file),audit);
  else if(next)save(file,audit);
}
save(process.argv[3]??join(dir,next?id.toLowerCase()+'-review.json':'recheck.json'),result);
console.log(result.reviews.length,'graded',levels.map(level=>[level,result.reviews.filter(x=>x.level===level).length]));
console.log('disagreements',result.reviews.filter(x=>x.sameLocation===false||x.sameProof===false).length);
