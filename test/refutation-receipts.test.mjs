import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {cohort,verify} from '../experiments/refutation/summary.mjs';
import {read,root} from '../toolbox/lib.mjs';

const dir=join(root,'experiments/refutation');
const budget=read(join(dir,'budget.json'));
const coverage=read(join(dir,'coverage.json'));
for(const [name,limit] of [['primary',false],['supplementary',true]]){
  test(name+' scores distinguish the prespecified sample from ceiling trials',()=>{
    const result=cohort(limit);
    assert.deepEqual(result.primary,[]);
    assert.equal(result.moreSolved,false);
    assert.equal(result.lowerCost,false);
    for(const arm of Object.values(result.positiveArms))assert.equal(arm.n,6);
    assert.equal(result.cases.filter(r=>r.classification==='negative').length,1);
    for(const v of Object.values(result.secondaryTiming)){
      assert.equal(v.pairs.length,6);
      for(const p of v.pairs)assert.equal(p.totalMs,p.draftMs+p.remainingMs);
    }
  });
}
test('pilot tickets are separate from the 45 formal sessions, and sealed claims never double-count a control',()=>{
  const sealed=new Set(),repairs=new Set();
  const visits=coverage.flatMap(g=>g.members);
  assert.equal(visits.length,57);
  assert.equal(coverage.length,9);
  for(const [id,limit] of [['P1',false],['P2',false],['P3',false],['P1',true],['P2',true]]){
    const s=verify(id,limit);
    const replay=read(join(dir,limit?'limits':'',id.toLowerCase()+'-audit.json'));
    for(const row of [...s.records,...(s.pilot?.records??[])]){
      const name=limit?'L'+id[1]:id;
      const batch=coverage.find(x=>x.id===name&&x.stage===(row.before?'formal':'pilot'));
      const ticket=batch.members.find(x=>x.sha===row.sha);
      assert.equal(ticket.round,row.round);
      assert.equal(ticket.arm,row.arm??'A');
      assert(ticket.reads<=budget.reads&&ticket.bytes<=budget.bytes);
      if(row.before){
        assert.equal(ticket.reads,row.reads);
        assert.equal(ticket.bytes,row.bytes);
      }else assert.equal(batch.source,s.pilot.source);
      const before=row.before?.sha??row.initial;
      for(const sha of [before,row.sha]){
        assert.match(sha,/^[a-f0-9]{64}$/);
        assert(!sealed.has(sha));
        sealed.add(sha);
      }
      for(const r of [row,row.before]){
        const receipt=r?.repair.receipt;
        if(!receipt)continue;
        assert(!repairs.has(receipt));
        repairs.add(receipt);
      }
    }
    for(const group of replay.groups.filter(g=>g.verified)){
      assert.deepEqual(group.reasons,[]);
      for(const side of ['old','fixed']){
        const r=group[side];
        assert(r.same&&r.sameBusiness&&r.peerAlive&&r.cleanup&&r.reopen==='checked');
        assert.deepEqual(r.alive,Array(3).fill(side===(s.negative?'fixed':'old')));
        assert.equal(r.script,s.controls[side].script);
      }
    }
  }
  assert.equal(sealed.size,2*(45+12));
  assert.equal(repairs.size,2*36+12);
});
