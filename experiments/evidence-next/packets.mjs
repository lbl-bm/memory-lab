import assert from 'node:assert/strict';
import {join} from 'node:path';
import {existsSync,mkdirSync} from 'node:fs';
import {root,digest,save,read} from '../../toolbox/lib.mjs';
import {display} from '../agent-blind/materials.mjs';
import {text} from '../agent-blind/study.mjs';
import {hash} from '../../src/config.mjs';
import {base,budget,operation,question,ablation,refutation} from '../holdout-225/lib.mjs';
import {charge} from '../ablation/record.mjs';

// Recreate only the bytes delivered before submission, including pagination.
function received(row,index,used,elapsed,raw){
  const left=budget.bytes-used;
  const skip=Math.max(0,Number(row.a.skip)||0);
  let body=raw.slice(skip,skip+13000);
  while(Buffer.byteLength(body)>Math.min(14000,left)-130)body=body.slice(0,Math.floor(body.length*.95));
  const more=skip+body.length<raw.length?' skip='+String(skip+body.length):'';
  const seconds=Math.floor((budget.seconds*1000-elapsed)/1000);
  // The header was formatted just before recording the elapsed time.
  for(const remaining of [seconds,seconds+1]){
    const out='['+(index+1)+'/22 '+remaining+'s '+Math.floor((left-Buffer.byteLength(body)-130)/1024)+'KiB left'+more+']\n'+body+'\n';
    if(Buffer.byteLength(out)===row.bytes&&hash(out)===row.sha)return body;
  }
  throw Error('Delivered page hash mismatch at read '+(index+1));
}
for(const q of process.argv.slice(2)){
  if(!operation)assert(['T1','E1','X1','H1'].includes(q));
  const dir=operation?base:join(root,'runs',q==='H1'?'evidence-next':'holdout');
  const grade=join(operation?question(q,{archive:true}):join(dir,q),'grade');
  const target=join(operation?base:join(root,'runs/evidence-next'),'packets');
  mkdirSync(target,{recursive:true});
  const index=read(join(grade,'index.json'));
  for(const [alias,{id,sha}] of Object.entries(index)){
    const desk=join(dir,'desks',id);
    const meta=read(join(desk,'meta.json')),reply=read(join(desk,'answer.json'));
    assert.equal(sha,digest(join(desk,'answer.json')));
    assert.equal(reply.log,digest(join(desk,'reads.jsonl')));
    const rows=text(join(desk,'reads.jsonl')).trim().split('\n').map(s=>JSON.parse(s));
    let used=0;
    const evidence=[];
    for(const [i,row] of rows.entries()){
      if(['mem','again','trace','check'].includes(row.op)&&row.valid){
        const v=row.op==='mem'?display(join(dir,q,'runs',meta.prefetch,meta.session)):read(join(desk,row.op,'result.json'));
        const raw=typeof v==='string'?v:JSON.stringify(v);
        const elapsed=row.at+row.ms-rows[0].at+charge(meta,rows.slice(0,i+1),refutation);
        const page=received(row,i,used,elapsed,raw);
        evidence.push({op:ablation?row.op:undefined,request:row.a,page});
      }
      used+=row.bytes;
    }
    const candidates=reply.answer.top.map(({target,edge,holder,evidence})=>({target,edge,holder,evidence}));
    const file=join(target,q+'-'+alias+'.json'),packet={candidates,note:reply.answer.note,evidence,
      decision:ablation?reply.answer.decision:undefined,plan:ablation?reply.answer.plan:undefined};
    if(operation&&existsSync(file))assert.deepEqual(read(file),JSON.parse(JSON.stringify(packet)));
    else save(file,packet);
  }
  console.log(q,Object.keys(index).length,'packets');
}
