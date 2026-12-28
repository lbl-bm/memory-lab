import test from 'node:test';
import assert from 'node:assert/strict';
import {hash} from '../src/config.mjs';
import {members} from '../experiments/joint/binding.mjs';
import {declaration,checkLog,toolsFor} from '../experiments/ablation/record.mjs';
import {grade,summarize,verifiedCollection} from '../experiments/ablation/score.mjs';

test('only the assigned tool is available after a single immutable source draft',()=>{
  const open={op:'open',at:10,ms:1},answer={top:[],edits:[],decision:'unknown',plan:'review'};
  const initial={at:15,answer,log:hash(JSON.stringify(open)+'\n')};
  const lock={op:'lock',a:answer,at:15,ms:1};
  assert(declaration(answer));
  assert(!declaration({...answer,decision:'fault'}));
  for(const [arm,allow] of Object.entries({A:[],B:['mem'],C:['mem','services','trace'],D:['mem','services','check'],E:['mem','services','trace','check']})){
    assert.deepEqual(toolsFor(arm),allow);
    for(const op of [...toolsFor('E'),'again']){
      const call={op,a:{},at:20,ms:2};
      const testCall=()=>checkLog([open,lock,call],arm,initial);
      if(allow.includes(op))assert.equal(testCall(),1);
      else assert.throws(testCall);
      assert.throws(()=>checkLog([open,{...call,at:12},lock],arm,{...initial,
        log:hash([open,{...call,at:12}].map(r=>JSON.stringify(r)+'\n').join(''))}));
    }
  }
  assert.throws(()=>checkLog([open,lock,lock],'E',initial));
  assert.throws(()=>checkLog([open,{...lock,a:{}}],'E',initial));
  assert.throws(()=>checkLog([open,lock],'E',{...initial,log:'changed'}));
});

test('absence requires three collected identities, a live peer and matching post-seal replay',()=>{
  const selection={opened:['a'],peer:['b']},alias='1234',sha='ok';
  const item={status:'observed',selection,sha,operation:[0,1,2,3],peerAlive:true,alive:[false,false,false],paths:Array(3).fill('collected')};
  const claim={op:'trace',member:0};
  const replay={groups:[{verified:true,specSha:members(selection)[0].specSha,sources:[{alias,sha,...claim}]}]};
  const check=(extra={})=>verifiedCollection(alias,claim,{trace:{...item,...extra}},replay);
  assert(check());
  for(const extra of [{peerAlive:false},{alive:[false,true,false]},{paths:[]},{sha:'other'},{selection:{opened:['b']}}])assert(!check(extra));
  replay.groups[0].verified=false;
  assert(!check());
});

test('corrections, regressions, abstention, unnecessary edits and paired costs stay separate',()=>{
  const hit={within:true,rank:1,peerBlame:false,decision:'fault',clear:false,edits:1,repair:{status:'released'}};
  const ok=grade(hit,false),bad=grade({...hit,rank:null,repair:{status:'invalid-edit'}},false);
  assert(grade(hit,true).wrongEdit);
  const clear={...hit,decision:'clear',clear:true,edits:0,rank:null,repair:{status:'abstained'}};
  assert(grade(clear,true).solved);
  assert(!grade({...clear,decision:'unknown'},true).solved);
  assert(!grade({...clear,edits:1},true).solved);
  const rows=[...'ABCDE'].flatMap((arm,i)=>[1,2,3].map(round=>({arm,round,ms:100+round+i,toolMs:i,
    repair:hit.repair,proof:true,before:{outcome:round===1?bad:ok},outcome:round===2?bad:ok})));
  const {arms,paired}=summarize(rows,false);
  assert.deepEqual(arms.C.diagnosis,{gain:1,loss:1,kept:1,neither:0});
  assert.equal(paired['E-B'].medianMs,3);
  assert.equal(paired['E-C'].solved,0);
});
