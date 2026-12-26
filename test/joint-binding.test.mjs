import assert from 'node:assert/strict';
import test from 'node:test';
import {members,verifiedSource} from '../experiments/joint/binding.mjs';

const selection={opened:['one'],peer:['two'],link:['child'],paths:[['root','entries']],skip:17,
  also:{opened:['one','child'],peer:['two','child'],where:{active:true}}};
const [first,second]=members(selection);

test('replay groups use only the identity selector, including its filters',()=>{
  assert.deepEqual(first.spec,{opened:['one'],peer:['two']});
  assert.deepEqual(second.spec,selection.also);
  assert.equal(second.specSha,members({where:{active:true},peer:['two','child'],opened:['one','child']})[0].specSha);
  assert.notEqual(second.specSha,members({...selection.also,where:{active:false}})[0].specSha);
});

function fixture(op){
  const observation={status:'observed',operation:[0,1,2,3],alive:[true,true,true],peerAlive:true,
    paths:Array(3).fill('observed-path'),issues:[null],
    states:[['identity-match','identity-match','identity-match','not-in-path']]};
  const item={...observation,selection,sha:'session',also:structuredClone(observation)};
  const source={alias:'answer',op,member:1,sha:item.sha};
  const group={verified:true,specSha:second.specSha,sources:[source]};
  const verify=(member=1)=>verifiedSource('answer',{op,member},{[op]:item},{groups:[group]});
  return {verify,item,group,source};
}

for(const op of ['trace','check'])test(op+' cannot borrow the other member or a separate replay',()=>{
  const {verify,item,group,source}=fixture(op);
  assert.equal(verify(),true);
  assert.equal(verify(0),false);
  item.status='inconclusive';
  assert.equal(verify(),true);
  for(const [key,other] of Object.entries({alias:'else',op:op==='trace'?'check':'trace',member:0,sha:'else'})){
    const saved=source[key];
    source[key]=other;
    assert.equal(verify(),false);
    source[key]=saved;
  }
  group.specSha=first.specSha;
  assert.equal(verify(),false);
  group.specSha=second.specSha;
  group.verified=false;
  assert.equal(verify(),false);
});

test('a matched path needs the same three live generations and a live companion',()=>{
  const {verify,item:{also}}=fixture('check');
  for(const [key,value] of Object.entries({alive:[true,false,true],peerAlive:false,operation:[0,1,2],
    states:[['identity-match','identity-match']],issues:['limit']})){
    const saved=also[key];
    also[key]=value;
    assert.equal(verify(),false);
    also[key]=saved;
  }
  also.states=[['identity-match','identity-match','not-in-path','not-in-path'],
    ['not-in-path','not-in-path','identity-match','not-in-path']];
  also.issues=[null,null];
  assert.equal(verify(),false);
});

test('a missing path cannot be supplied by the other member',()=>{
  const {verify,item}=fixture('trace');
  item.also.paths[1]='insufficient-evidence';
  assert.equal(verify(),false);
});
