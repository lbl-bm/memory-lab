import test from 'node:test';
import assert from 'node:assert/strict';
import {install} from '../experiments/operation-identity/observe.mjs';

function fixture(t,spec={}){
  const live=new Map(),all=new Map(),peer={type:'wanted'},state={live,all,peer};
  globalThis.lab={services:()=>new Map([['work',state]])};
  t.after(()=>{delete globalThis.lab;delete globalThis.__mlOperation;});
  install({opened:['work','all','@values'],where:{type:'wanted'},peer:['work','peer'],...spec});
  const watch=globalThis.__mlOperation;
  assert.equal(watch.pick('peer'),peer);
  return {watch,peer,all,live,state};
}

test('identity follows enter and exit, not cache order, labels or replacement at the same key',t=>{
  const {watch,peer,all,live}=fixture(t,{keysIn:['work','live']});
  all.set(8,{type:'wanted'});
  live.set(8,true);
  for(let i=0;i<4;i++){
    watch.before();
    const current={type:'wanted'};
    all.set(i,current);live.set(i,true);
    assert.equal(watch.pick('opened'),current);
    live.delete(i);
    assert.deepEqual(watch.after(),{before:1,matched:2,newInScope:1,exit:'left-scope',after:1});
    assert.equal(watch.pick('peer'),peer);
  }
  watch.before();
  live.set(1,true);
  assert.throws(()=>watch.pick('opened'),/reused-subject/);
});

test('read-only key traversal follows a moved active chain without returning the index entry',t=>{
  const {watch,all}=fixture(t,{opened:['work','all','@get:head','@lookup:__link','@lookup:next']});
  const head={__link:null},obj={type:'wanted'};
  all.set('head',head);
  watch.before();
  head.__link=1;all.set(1,{next:2});all.set(2,obj);
  assert.equal(watch.pick('opened'),obj);
  head.__link=null;
  assert.equal(watch.after().exit,'left-scope');
  assert.equal(all.get(2),obj);
});

test('a surviving member is not evidence of leaving the active scope',t=>{
  const {watch,all}=fixture(t);
  watch.before();
  all.set(1,{type:'wanted'});
  watch.pick('opened');
  assert.equal(watch.after().exit,'still-in-scope');
  watch.before();
  assert.throws(()=>watch.pick('opened'),/preexisting-subject/);
});

test('moving an object out of one slot does not establish exit from the collection',t=>{
  for(const [step,expected] of [['@items:0','left-scope'],['@items','still-in-scope']]){
    const {watch,state}=fixture(t,{opened:['work','list',step]});
    state.list=[{type:'other'}];
    watch.before();
    const item={type:'wanted'};
    state.list.unshift(item);
    assert.equal(watch.pick('opened'),item);
    state.list.push(state.list.shift());
    assert.equal(watch.after().exit,expected);
    assert(state.list.includes(item));
  }
});

test('ambiguous new candidates, a replaced peer and an old object changing type fail closed',t=>{
  const {watch,all,state}=fixture(t);
  const old={type:'other'};
  all.set(0,old);watch.before();
  old.type='wanted';
  assert.throws(()=>watch.pick('opened'),/preexisting-subject/);
  all.set(1,{type:'wanted'});all.set(2,{type:'wanted'});
  assert.throws(()=>watch.pick('opened'),/ambiguous-subject/);
  state.peer={type:'wanted'};
  assert.throws(()=>watch.pick('peer'),/companion-replaced/);
});

test('reject accessors, over-limit partial matches and peer reuse',t=>{
  const {watch,all,peer}=fixture(t);
  watch.before();all.set(0,peer);
  assert.throws(()=>watch.pick('opened'),/reused-subject/);
  all.set(0,{get type(){throw Error('should not call');}});
  assert.throws(()=>watch.pick('opened'),/selector-accessor/);
  for(let i=0;i<4100;i++)all.set(i,{type:i?'other':'wanted'});
  assert.throws(()=>watch.pick('opened'),/selection-limit/);
  assert.throws(()=>install({opened:['work','__proto__']}),/invalid-selector/);
});
