import test from 'node:test';
import assert from 'node:assert/strict';
import {choice,validate} from '../experiments/oss-three/run.mjs';
import {here,budget,ticket} from '../experiments/oss-three/lib.mjs';
import {summarize} from '../experiments/oss-three/score.mjs';
import {read,digest} from '../toolbox/lib.mjs';
import {join} from 'node:path';

test('published study reconciles all trials and distinguishes shutdown failures',()=>{
  const r=read(join(here,'results.json'));
  assert.equal(r.protocol,digest(join(here,'protocol.md')));
  assert.deepEqual(r.budget,budget);
  assert.deepEqual(summarize(r.records),{arms:r.arms,deltas:r.deltas,gate:r.gate});
  const sessions=new Set(r.browser.map(x=>x.sha));
  assert.equal(sessions.size,21);
  assert(r.browser.every(s=>s.ok&&!s.strict&&s.lateShutdown===1));
  assert.equal(r.shutdownErrorHashes.length,1);
  for(const record of r.records){
    assert(record.reads<=budget.reads&&record.bytes<=budget.bytes&&record.ms<=budget.seconds*1000);
    assert(sessions.has(record.repair.receipt));
    for(const x of Object.values(record.evidence))assert(sessions.has(x.sha));
    if(!record.proof)continue;
    const {check}=record.evidence;
    assert.equal(new Set(check.slots).size,3);
    assert(check.states.some(path=>path.slice(0,3).every(s=>s==='identity-match')));
    assert(check.states.some(path=>path.slice(0,3).every(s=>s==='not-in-path')&&path.at(-1)==='identity-match'));
  }
});

test('a correct guess or working patch cannot replace autonomous runtime verification',()=>{
  const rows=['A','B','C'].flatMap((arm,i)=>[1,2,3].map(round=>({
    arm,round,rank:1,proof:false,peerBlame:false,ms:round*100+i*50,within:true,repair:{status:'released'}
  })));
  assert.equal(summarize(rows).arms.C.top3,3);
  assert.equal(summarize(rows).gate,false);
  rows[6].proof=rows[7].proof=true;
  assert.equal(summarize(rows).gate,true);
  assert.equal(summarize(rows).deltas['C-B'].medianPairedMs,50);
  rows[8].peerBlame=true;
  assert.equal(summarize(rows).gate,false);
  rows[8].peerBlame=false;
  rows[6].within=false;
  assert.equal(summarize(rows).arms.C.verified,1);
  rows[6].within=true;
  rows[6].repair.status=rows[7].repair.status='retained';
  assert.equal(summarize(rows).gate,false);
  rows[6].round=2;
  assert.throws(()=>summarize(rows));
});

test('observation selectors use the chosen service, object and role at each visit',t=>{
  const peer={},a={},b={};
  let active=a;
  const model={get current(){return active;},other:[peer],list:new Set([a,b]),cache:new Map([['active',a],[b,peer]])};
  const services=new Map([['model',model]]);
  t.after(()=>{delete globalThis.lab;});
  globalThis.lab={services:()=>services};
  const select=choice({opened:['model','current'],peer:['model','other','0']});
  assert.equal(select('opened'),a);
  active=b;
  assert.equal(select('opened'),b);
  assert.equal(select('peer'),peer);
  for(const [field,selector,want] of [['list','@set:1',b],['cache','@get:active',a],
    ['cache','@keys:1',b],['cache','@values:1',peer]]){
    assert.equal(choice({opened:['model',field,selector]})('peer'),want);
  }
  for(const field of ['absent','list.size']){
    assert.throws(()=>choice({opened:['model',field]})('opened'),/unresolved-selection/);
  }
  assert.throws(()=>choice({opened:['model','list','size']})('opened'),/unresolved-selection/);
});

test('selection and post-GC path languages have different limits',()=>{
  const opened=['model','chosen'];
  const paths=[['service','items','@items'],['service','table','@keys']];
  validate({opened,paths});
  for(const step of ['@items','@keys','@set:-1','__proto__','constructor','f()','a";','']){
    assert.throws(()=>validate({opened,peer:['model',step]}));
  }
  for(const bad of [[['svc','@keys:1']],Array(9).fill(paths[0]),[['svc']], [['svc','method()']]]){
    assert.throws(()=>validate({opened,paths:bad}));
  }
  assert.throws(()=>ticket('../another'));
});
