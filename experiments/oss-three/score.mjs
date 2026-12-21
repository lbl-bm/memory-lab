import assert from 'node:assert/strict';
import {median} from '../agent-blind/score.mjs';
import {budget} from './lib.mjs';

export function summarize(records) {
  const arms={},deltas={};
  assert.equal(records.length,budget.arms.length*budget.repeats);
  const paired={};
  for(const arm of budget.arms) {
    const rows=records.filter(r=>r.arm===arm).sort((x,y)=>x.round-y.round);
    assert.deepEqual(rows.map(r=>r.round),[1,2,3]);
    paired[arm]=rows;
    const count=f=>rows.filter(f).length;
    const med=f=>median(rows.map(f).filter(Number.isFinite));
    const hit=r=>r.within && !r.peerBlame && [1,2,3].includes(r.rank);
    arms[arm]={n:rows.length,first:count(r=>hit(r)&&r.rank===1),top3:count(hit),
      verified:count(r=>hit(r)&&r.proof===true),peerBlame:count(r=>r.peerBlame),
      repairs:count(r=>r.within&&r.repair.status==='released'),
      medianMs:med(r=>r.ms),medianToolMs:med(r=>r.toolMs),medianBuildMs:med(r=>r.repair.buildMs),
      medianRetestMs:med(r=>r.repair.ms),medianEndToEndMs:med(r=>r.ms+r.repair.buildMs+r.repair.ms)};
  }
  for(const [x,y] of ['BA','CA','CB']){
    const diff=paired[x].map((r,i)=>r.ms-paired[y][i].ms);
    deltas[x+'-'+y]={byRoundMs:diff,medianPairedMs:median(diff),differenceOfMediansMs:arms[x].medianMs-arms[y].medianMs};
  }
  const {verified,repairs,peerBlame}=arms.C;
  return {arms,deltas,gate:verified>=2&&repairs>=2&&peerBlame===0};
}
