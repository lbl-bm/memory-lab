import assert from 'node:assert/strict';
import {median} from '../agent-blind/score.mjs';
import {summarize} from '../oss-three/score.mjs';

export function evaluate(rows){
  const s=summarize(rows);
  const delta={};
  for(const arm of ['A','B']){
    delta['C-'+arm]=Object.fromEntries(['top3','repairs','verified'].map(field=>[field,s.arms.C[field]-s.arms[arm][field]]));
  }
  return {...s,delta};
}

export function combine(studies){
  assert(studies.length && new Set(studies.map(q=>q.id)).size===studies.length);
  const arms={},paired={};
  for(const arm of ['A','B','C']){
    const rows=studies.flatMap(q=>q.records.filter(r=>r.arm===arm));
    const totals=Object.fromEntries(['first','top3','peerBlame','verified','repairs'].map(field=>
      [field,studies.reduce((s,q)=>s+q.arms[arm][field],0)]));
    const med=f=>median(rows.map(f).filter(Number.isFinite));
    arms[arm]={n:rows.length,...totals,medianMs:med(r=>r.ms),medianToolMs:med(r=>r.toolMs),
      medianBuildMs:med(r=>r.repair.buildMs),medianRetestMs:med(r=>r.repair.ms),
      medianEndToEndMs:med(r=>r.ms+r.repair.buildMs+r.repair.ms),
      complete:rows.filter(r=>Number.isFinite(r.repair.ms+r.repair.buildMs)).length};
  }
  for(const pair of ['B-A','C-A','C-B']){
    const [x,,y]=pair;
    const differences=studies.flatMap(q=>q.deltas[pair].byRoundMs);
    const d={medianPairedMs:median(differences)};
    for(const field of ['top3','repairs','verified']){
      const diff=studies.map(q=>q.arms[x][field]-q.arms[y][field]);
      d[field]={gain:arms[x][field]-arms[y][field],win:diff.filter(n=>n>0).length,
        tie:diff.filter(n=>n===0).length,loss:diff.filter(n=>n<0).length};
    }
    paired[pair]=d;
  }
  return {arms,paired,passed:studies.filter(q=>q.gate).map(q=>q.id)};
}
