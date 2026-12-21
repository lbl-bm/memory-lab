import assert from 'node:assert/strict';
import { budget } from './study.mjs';

export function median(items) {
  const a=items.toSorted((x,y)=>x-y),mid=Math.floor(a.length/2);
  return a.length?(a[mid]+a[a.length-1-mid])/2:null;
}
export function stable(rows) {
  return rows.length===budget.repeats && rows.every(x=>!x.peerBlame) && rows.filter(x=>x.hit).length>=2;
}
export function score(records) {
  const questions=[...new Set(records.map(x=>x.q))].sort();
  const arms={};
  for(const arm of budget.arms) {
    const a=records.filter(r=>r.arm===arm);
    assert.equal(a.length,questions.length*budget.repeats);
    const count=arr=>arr.filter(Boolean).length;
    const byQuestion={};
    for(const q of questions) {
      const rows=a.filter(r=>r.q===q);
      assert.equal(new Set(rows.map(x=>x.round)).size,budget.repeats);
      byQuestion[q]={hits:count(rows.map(x=>x.hit)),stable:stable(rows),repairs:count(rows.map(x=>x.repaired))};
    }
    const measured=a.filter(x=>x.ms!=null);
    const med=k=>median(measured.map(x=>x[k]));
    arms[arm]={n:a.length,hit:count(a.map(x=>x.hit)),first:count(a.map(x=>x.hit&&x.rank===1)),
      peerBlame:count(a.map(x=>x.peerBlame)),repairs:count(a.map(x=>x.repaired)),
      stable:count(Object.values(byQuestion).map(x=>x.stable)),byQuestion,
      times:measured.length,medianMs:med('ms'),medianBytes:med('bytes'),medianCalls:med('calls'),
      medianToolMs:med('toolMs'),medianPrepaidMs:med('prepaidMs')};
  }
  const deltas={};
  for(const [to,from] of ['BA','CA','CB','DC']) {
    const pairs=records.filter(r=>r.arm===to).map(r=>[r,records.find(b=>b.q===r.q&&b.arm===from&&b.round===r.round)]);
    const changed=key=>({gains:pairs.filter(([a,b])=>a[key]&&!b[key]).length,
      losses:pairs.filter(([a,b])=>!a[key]&&b[key]).length});
    deltas[to+'-'+from]={hit:changed('hit'),repair:changed('repaired'),
      pairedMedianMs:median(pairs.filter(p=>p.every(r=>r.ms!=null)).map(([a,b])=>a.ms-b.ms))};
  }
  return {arms,deltas};
}
