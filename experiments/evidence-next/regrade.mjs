import assert from 'node:assert/strict';
import {join} from 'node:path';
import {root,read,save,digest} from '../../toolbox/lib.mjs';

const dir=join(root,'runs/evidence-next');
const here=import.meta.dirname;
const levels=['none','other','path','exact'];
const prior=join(here,'../holdout-225/results.json');
const next=process.argv[2]==='H1';
const questions=next?['H1']:['T1','E1','X1'];
const source=read(join(dir,next?'H1/grade/votes.json':'source-votes.json'));
const evidence=read(join(dir,next?'H1/grade/evidence.json':'evidence-votes.json'));
const result={protocol:digest(join(here,'protocol.md')),previous:next?undefined:digest(prior),reviews:[]};
for(const q of questions){
  const old=next?null:read(prior).studies.find(s=>s.id===q).records;
  const grade=join(dir,'H1/grade');
  const ids=next?Object.keys(read(join(grade,'index.json'))):old.map(x=>x.alias);
  const src=next?source:source[q],ev=next?evidence:evidence[q];
  for(const sheet of [src,ev])assert.deepEqual(Object.keys(sheet).sort(),ids.toSorted());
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
    audit[alias]={proof,review};
    const record=old?.find(x=>x.alias===alias);
    result.reviews.push({q,alias,packet:digest(packet),rank,peerBlame,why,level,overclaim,review,
      sameLocation:record?rank===record.rank&&peerBlame===record.peerBlame:undefined,
      sameProof:record?proof===record.proof:undefined});
  }
  if(next)save(join(grade,'audit.json'),audit);
}
save(process.argv[3]??join(dir,next?'h1-review.json':'recheck.json'),result);
console.log(result.reviews.length,'graded',levels.map(level=>[level,result.reviews.filter(x=>x.level===level).length]));
console.log('disagreements',result.reviews.filter(x=>x.sameLocation===false||x.sameProof===false).length);
