import assert from 'node:assert/strict';
import {median} from '../agent-blind/score.mjs';
import {members} from '../joint/binding.mjs';

const arms=['A','B','C','D','E'];
const contrasts=['B-A','C-B','D-B','E-B','E-C','E-D'];
const med=(rows,f)=>median(rows.map(f).filter(Number.isFinite));

// Empty paths alone do not exonerate a suspected holder. The selected subjects
// must be gone and the identical selections must match both hidden controls.
export function verifiedCollection(alias,{op,member},evidence,replay){
  if(!['trace','check'].includes(op)||![0,1].includes(member))return false;
  const run=evidence[op],item=member?run?.also:run;
  if(item?.status!=='observed'||!item.peerAlive||item.operation?.length!==4||
     item.alive?.length!==3||!item.alive.every(s=>s===false))return false;
  const collected=row=>row?.length===3&&row.every(s=>s==='collected');
  if(op==='trace'?!collected(item.paths):!item.states?.some(row=>collected(row.slice(0,3))))return false;
  const spec=members(run.selection)[member];
  return !!spec&&replay.groups.some(g=>g.verified&&g.specSha===spec.specSha&&g.sources.some(s=>
    s.alias===alias&&s.op===op&&s.member===member&&s.sha===run.sha));
}

export function grade(row,negative){
  const {decision,rank,clear,peerBlame,within,repair,edits}=row;
  assert(['clear','unknown','fault'].includes(decision)&&typeof peerBlame==='boolean'&&typeof clear==='boolean');
  const hit=within&&!peerBlame&&(negative?clear&&decision==='clear'&&!edits:decision==='fault'&&[1,2,3].includes(rank));
  return {hit,first:hit&&(negative||rank===1),solved:negative?hit:within&&repair.status==='released',
    wrongEdit:negative&&edits>0,abstained:decision==='unknown'};
}

function changes(records,metric){
  const count=(a,b)=>records.filter(r=>r.before.outcome[metric]===a&&r.outcome[metric]===b).length;
  return {gain:count(false,true),loss:count(true,false),kept:count(true,true),neither:count(false,false)};
}

export function summarize(records,negative){
  const groups={},paired={},sorted={};
  assert.equal(records.length,15);
  for(const arm of arms){
    const rows=sorted[arm]=records.filter(r=>r.arm===arm).sort((a,b)=>a.round-b.round);
    assert.deepEqual(rows.map(r=>r.round),[1,2,3]);
    const count=f=>rows.filter(f).length;
    const stats=groups[arm]={n:rows.length,first:count(r=>r.outcome.first),top3:count(r=>r.outcome.hit),
      solved:count(r=>r.outcome.solved),peerBlame:count(r=>r.peerBlame),misEdits:count(r=>r.outcome.wrongEdit),
      abstained:count(r=>r.outcome.abstained),verified:count(r=>r.outcome.hit&&r.proof),
      changedPatch:count(r=>r.patch!==r.before.patch),diagnosis:changes(rows,'hit'),resolution:changes(rows,'solved'),
      initialMs:med(rows,r=>r.before.ms),medianMs:med(rows,r=>r.ms),toolMs:med(rows,r=>r.toolMs),
      buildMs:med(rows,r=>r.repair.buildMs),retestMs:med(rows,r=>r.repair.ms)};
    stats.gate=stats.peerBlame===0&&stats.solved>=2&&(negative?stats.misEdits===0:stats.verified>=2);
  }
  for(const pair of contrasts){
    const [x,y]=pair.split('-');
    const times=f=>sorted[x].map((r,i)=>f(r)-f(sorted[y][i]));
    paired[pair]={hit:groups[x].top3-groups[y].top3,solved:groups[x].solved-groups[y].solved,
      deltaMs:times(r=>r.ms),toolDeltaMs:times(r=>r.toolMs),medianMs:median(times(r=>r.ms))};
  }
  return {negative,arms:groups,paired};
}

export function combine(studies){
  const positive=studies.filter(s=>!s.negative);
  const contrast={};
  for(const pair of contrasts){
    const rows=positive.map(s=>s.paired[pair]);
    contrast[pair]={hit:rows.reduce((n,r)=>n+r.hit,0),solved:rows.reduce((n,r)=>n+r.solved,0),
      medianMs:median(rows.flatMap(r=>r.deltaMs)),medianToolMs:median(rows.flatMap(r=>r.toolDeltaMs))};
  }
  return {positiveContrasts:contrast};
}
