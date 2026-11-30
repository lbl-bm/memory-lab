import test from 'node:test';
import assert from 'node:assert/strict';
import {checkpointCollections,displacedCohorts,membershipLimit} from '../src/member-turnover.mjs';
const subject=77;
function stages(sets) {
  return sets.map(ids=>({observed:ids.includes(subject),boundFunction:5,membership:{holder:91,ids:new Set(ids)}}));
}
function score(x){return displacedCohorts(x,x.length-2);}
const good=()=>stages([[],[77],[77,3],[77,4],[77,4]]);
test('one exact older member outlives a fully replaced younger cohort, even at equal cardinality',()=>{
  const proof=score(good());assert.equal(proof.length,1);
  assert.deepEqual(proof[0],{admissionCheckpoint:2,admitted:[3],departures:[{checkpoint:3,ids:[3]}],survivingReplacements:[4]});
  assert.deepEqual(score(good()),proof); // A permitted reservation with the same observations receives identical evidence.
});
test('growth alone, moving a holder, losing a receiver, rebound functions and incomplete sets cannot supply a witness',()=>{
  assert.deepEqual(score(stages([[],[77],[77,3],[77,3,4],[77,3,4]])),[]);
  for(const alter of [x=>{x[2].membership.holder=90;},x=>{x[2].boundFunction=6;},x=>{x[2].observed=false;},
    x=>{x[2].membership={reason:'shared-slot-budget'};},x=>{x.at(-1).observed=null;}]){
    const x=good();alter(x);assert.deepEqual(score(x),[]);
  }
});
test('a whole younger admission cohort must disappear and a fresh replacement survive; returned peer IDs cannot certify a new admission',()=>{
  assert.deepEqual(score(stages([[],[77],[77,2,3],[77,3,4],[77,3,4]])),[]);
  assert.deepEqual(score(stages([[],[77],[77,3],[77],[77,4],[77,4]])),[]);
  assert.deepEqual(score(stages([[3],[77],[77,3],[77,4],[77,4]])),[]);
  assert.deepEqual(score(stages([[],[77],[77,3],[77,4],[77,3,4]])),[]);
});
test('collection observations deduplicate per stage and fail closed on duplicate slots, primitive edges or identity budget',()=>{
  const e=(id,index,type='object')=>({name:index,type:'element',to:{id,type,name:'Object'}});
  const ledger={used:membershipLimit-1,denied:0,ambiguous:0},read=checkpointCollections(ledger),m=[e(1,0)];
  assert.deepEqual([...read(9,m,m).ids],[1]);assert.equal(read(9,m,m),read(9,m,m));
  assert.equal(read(10,m,m).reason,'membership-id-budget');assert.equal(ledger.used,membershipLimit);
  const fresh=checkpointCollections({used:0,denied:0,ambiguous:0});
  assert.equal(fresh(1,[...m,e(2,1,'number')],m).reason,'ambiguous-or-unsupported-members');
  assert.equal(fresh(2,[...m,e(1,1)],[...m,e(1,1)]).reason,'ambiguous-or-unsupported-members');
});
