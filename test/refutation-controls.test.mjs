import assert from 'node:assert/strict';
import {test} from 'node:test';
import {join} from 'node:path';
import {read,digest,root} from '../toolbox/lib.mjs';

const dir=join(root,'experiments/refutation');
const frozen=read(join(dir,'frozen.json'));
test('the optional route preserves the locked tool, the three arms and the shared allowance',()=>{
  const prev=read(join(dir,'../ablation/frozen.json'));
  assert.equal(frozen.tool,prev.tool);
  assert.deepEqual(frozen.budget,{...prev.budget,arms:['A','B','C']});
  for(const f of ['src','toolbox','tools/ownership.mjs','experiments/joint/observe.mjs',
    'experiments/operation-identity/observe.mjs','experiments/holdout-225/run.mjs','experiments/holder-v2/paths.mjs']){
    assert(frozen.objects[f]);
    assert.equal(frozen.objects[f],prev.objects[f]);
  }
});

for(const [slot,first,second] of [['P1','coordinates','membership'],['P2','directory','archive']]){
  test('L'+slot[1]+' holds the same three generations by two independently removable routes',()=>{
    const at=join(dir,'limits/fixtures',slot,'private');
    const key=read(join(at,'key.json'));
    assert.equal(key.selection,digest(join(at,'selection.json')));
    assert.equal(key.negative,false);
    const rows=key.preflight;
    const checks=[['old',3,3],[first,0,3],[second,3,0],['fixed',0,0]];
    assert.equal(new Set(checks.map(([side])=>rows[side].sha256)).size,4);
    assert.equal(new Set(checks.map(([side])=>rows[side].script)).size,4);
    for(const [side,a,b] of checks){
      const row=rows[side];
      assert.match(row.sha256,/^[a-f0-9]{64}$/);
      assert.equal(row.retained,Math.max(a,b));
      assert.equal(row.peerBehavior??row.peer,'checked');
      assert.equal(row.reopen,'checked');
      const matches=row.check?.matches??[row.identityMatches[first],row.identityMatches[second],...row.identityMatches.otherPaths];
      assert.deepEqual(matches.slice(0,2),[a,b]);
      assert(matches.slice(2).every(x=>x===0));
    }
  });
}
