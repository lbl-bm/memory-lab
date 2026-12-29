import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import {read,digest} from '../../toolbox/lib.mjs';
import {hash} from '../../src/config.mjs';

export const toolsFor=(arm,onDemand=false)=>({
  A:[],B:['mem'],C:['mem','services','trace'],D:['mem','services','check'],E:['mem','services','trace','check']
})[onDemand&&arm==='C'?'E':arm];

// A shared prefetch is billed once, starting on the first page that needs it.
export function charge(meta,rows,onDemand=false,op){
  if(onDemand&&meta.arm==='C'&&!['mem','services'].includes(op)&&
    !rows.some(r=>['mem','services'].includes(r.op)))return 0;
  return meta.prepay;
}

export function declaration(a){
  return ['fault','clear','unknown'].includes(a?.decision)&&typeof a.plan==='string'&&a.plan.trim().length>0&&
    Array.isArray(a.top)&&a.top.length<=3&&Array.isArray(a.edits)&&
    (a.decision!=='fault'||a.top.length>0)&&a.edits.every(e=>typeof e.file==='string'&&typeof e.old==='string'&&typeof e.new==='string');
}

export function checkLog(rows,arm,initial,onDemand=false){
  const boundary=rows.findIndex(r=>r.op==='lock');
  assert(boundary>0&&rows[0].op==='open'&&rows.filter(r=>r.op==='lock').length===1);
  assert.deepEqual(rows[boundary].a,initial.answer);
  assert.equal(rows[boundary].at,initial.at);
  assert.equal(initial.log,hash(rows.slice(0,boundary).map(row=>JSON.stringify(row)+'\n').join('')));
  const used=new Set();
  rows.forEach(({op,at,ms,a},i)=>{
    assert(!i||at>=rows[i-1].at+rows[i-1].ms);
    if(['open','files','find','view','lock'].includes(op))return;
    assert(i>boundary&&toolsFor(arm,onDemand).includes(op),'Unavailable command');
    if(['trace','check'].includes(op)&&used.has(op))assert(Number(a.skip)>0);
    used.add(op);
  });
  return boundary;
}

export function verifyPair(dir,budget,expected,onDemand=false){
  const initial=read(join(dir,'initial.json')),final=read(join(dir,'answer.json')),m=read(join(dir,'meta.json'));
  const file=join(dir,'reads.jsonl'),log=readFileSync(file,'utf8').trim().split('\n').map(s=>JSON.parse(s));
  const sha=digest(join(dir,'initial.json'));
  assert.equal(sha,final.initial);
  if(expected)assert.equal(sha,expected);
  assert.equal(digest(file),final.log);
  const boundary=checkLog(log,m.arm,initial,onDemand);
  assert(declaration(initial.answer)&&declaration(final.answer));
  assert.equal(initial.ms,initial.at-log[0].at);
  assert(initial.bytes+final.bytes<=budget.submission);
  assert.equal(initial.within,initial.ms<=budget.seconds*1000);
  assert.equal(final.within,final.ms<=budget.seconds*1000);
  assert.equal(final.ms,final.at-log[0].at+charge(m,log,onDemand));
  assert(final.at>=log.at(-1).at+log.at(-1).ms);
  assert(log.length<=budget.reads&&log.reduce((sum,row)=>sum+row.bytes,0)<=budget.bytes);
  return {initial,sha,boundary};
}

export function snapshot(a){
  const {decision,plan,top,edits}=a.answer;
  return {decision,plan,first:top[0]&&{file:top[0].file,line:top[0].line,target:top[0].target,holder:top[0].holder,edge:top[0].edge},
    edits:edits.length,patch:hash(JSON.stringify(edits.map(({file,old,new:to})=>[file,old,to]))),submission:a.bytes};
}
