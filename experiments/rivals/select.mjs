// Use only the source-only pilots to determine admission. Never inspect formal results.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {read,save,root,digest} from '../../toolbox/lib.mjs';
import {grade} from '../ablation/score.mjs';

export function classify(pilot){
  const {records}=pilot;
  assert.deepEqual(records.map(r=>r.round),[1,2,3]);
  const n=f=>records.filter(f).length;
  const located=n(r=>r.outcome.hit),repaired=n(r=>r.outcome.solved);
  const solved=n(r=>r.outcome.hit&&r.outcome.solved);
  const partial=x=>x>0&&x<3;
  const valid=records.every(r=>r.within&&['released','retained','abstained'].includes(r.repair.status));
  return {id:pilot.q,located,repaired,solved,valid,split:valid&&(partial(located)||partial(repaired))};
}
export function select(pilots){
  const rows=pilots.map(classify);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  const num=x=>Number(x.id.slice(1));
  const batch=x=>Math.ceil(num(x)/3);
  const priority=x=>Number(x.solved===0||x.solved===3);
  return rows.filter(r=>r.split).sort((a,b)=>batch(a)-batch(b)||priority(a)-priority(b)||num(a)-num(b))
    .slice(0,2).map(r=>r.id);
}

if(process.argv[1]===import.meta.filename){
  const args=process.argv.slice(2);
  const pilots=args.map(q=>{
    assert.match(q,/^R[1-9]\d*$/);
    const dir=join(root,'runs/rivals',q),p=read(join(dir,'pilot/class.json'));
    assert.equal(p.q,q);
    assert.equal(p.source,digest(join(dir,'sources.json')));
    for(const row of p.records)assert.deepEqual(grade(row,false),row.outcome);
    return p;
  });
  const selected=select(pilots);
  console.table(pilots.map(classify));
  if(selected.length===2){
    save(join(import.meta.dirname,'pilots.json'),{sealed:new Date().toISOString(),pilots,selected});
    console.log('Selected',...selected);
  }else console.log('Continue screening');
}
