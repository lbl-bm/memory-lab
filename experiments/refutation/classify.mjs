import assert from 'node:assert/strict';
import {join} from 'node:path';
import {compare,verifySession} from '../../toolbox/review.mjs';
import {read,save,digest} from '../../toolbox/lib.mjs';
import {budget,ticket,question} from '../holdout-225/lib.mjs';
import {snapshot,verifyPair} from '../ablation/record.mjs';
import {grade} from '../ablation/score.mjs';
import {difficulty} from './score.mjs';

const q=process.argv[2],base=question(q),dir=join(base,'pilot');
const admission=read(join(base,'admission.json'));
assert(!admission.negative);
const old=join(base,'private',admission.old.file);
assert.equal(digest(old),admission.old.sha);
const before=verifySession(join(old,'..'));
const index=read(join(dir,'grade/index.json')),votes=read(join(dir,'grade/votes.json'));
const source=digest(join(base,'sources.json'));
assert.deepEqual(Object.values(index).map(r=>r.id).sort(),read(join(dir,'deck.json')).sort());
const records=Object.entries(index).map(([alias,{id,sha,initial}])=>{
  const desk=ticket(id),meta=read(join(desk,'meta.json')),a=read(join(desk,'answer.json'));
  assert(meta.pilot&&meta.q===q&&meta.source===source&&meta.arm==='A'&&meta.prepay===0);
  verifyPair(desk,budget,initial.sha,true);
  assert.equal(digest(join(desk,'answer.json')),sha);
  const run=join(dir,'assess',alias),score=read(join(run,'score.json'));
  assert.equal(score.sha,sha);
  const {status,receipt,retained,ms,buildMs}=score;
  if(receipt){
    const path=join(run,score.session);
    assert.equal(digest(join(path,'session.json')),receipt);
    if(['released','retained'].includes(status)){
      const r=verifySession(path);
      assert.equal(compare(before,r).reasons.length===0,status==='released');
    }
  }else assert.notEqual(status,'released');
  const {rank}=votes[alias];
  assert(rank===null||Number.isInteger(rank)&&rank>=1&&rank<=a.answer.top.length);
  const row={alias,round:meta.round,sha,initial:initial.sha,...snapshot(a),...votes[alias],
    ms:a.ms,within:a.within,repair:{status,receipt,retained,ms,buildMs}};
  row.outcome=grade(row,false);
  return row;
}).sort((a,b)=>a.round-b.round);
assert.deepEqual(records.map(r=>r.round),[1,2,3]);
const correct=records.filter(r=>r.outcome.hit&&r.outcome.solved).length;
save(join(dir,'class.json'),{q,source,records,correct,difficulty:difficulty(correct)});
console.log(q,correct,difficulty(correct));
