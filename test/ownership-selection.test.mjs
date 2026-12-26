import test from 'node:test';
import assert from 'node:assert/strict';
import {install} from '../experiments/operation-identity/observe.mjs';

const spec={
  opened:['ui','active','@items'],peer:['ui','active','@items'],
  witness:['view','data'],where:{kind:'preview'},
  peerWitness:['view','data'],peerWhere:{kind:'resident'}
};
function fixture(t,overrides={}){
  const item=kind=>({view:{data:{kind}}});
  const peer=item('resident'),active=[peer],ui={active};
  globalThis.lab={services:()=>new Map([['ui',ui]])};
  t.after(()=>{delete globalThis.lab; delete globalThis.__mlOperation;});
  install({...spec,...overrides});
  return {active,item,peer,w:globalThis.__mlOperation};
}

test('select the enclosing instance, even when the distinguishing child is transferred',t=>{
  const {w,item,active,peer}=fixture(t);
  const witness=item('preview').view;
  for(let round=0;round<4;round++){
    assert.equal(w.pick('peer'),peer);
    w.before();
    const instance={view:witness};
    active.push(instance);
    assert.equal(w.pick('opened'),instance);
    active.pop();
    assert.equal(w.after().exit,'left-scope');
    peer.view=item('resident').view;
  }
});

test('switching or deleting the child alone is not a lifetime boundary',t=>{
  const {w,item,active}=fixture(t);
  w.before();
  const instance=item('preview');
  active.push(instance);
  assert.equal(w.pick('opened'),instance);
  delete instance.view;
  assert.equal(w.after().exit,'still-in-scope');
  w.before();
  instance.view=item('preview').view;
  assert.throws(()=>w.pick('opened'),/preexisting-subject/);
});

test('two fresh owners of one witness remain ambiguous',t=>{
  const {w,item,active}=fixture(t);
  w.before();
  const first=item('preview');
  active.push(first,{...first});
  assert.throws(()=>w.pick('opened'),/ambiguous-subject/);
});

test('fail closed for unsafe witness paths and distinguish replaced peers sharing a child',t=>{
  const {w,active,peer}=fixture(t);
  assert.equal(w.pick('peer'),peer);
  active[0]={...peer};
  assert.throws(()=>w.pick('peer'),/companion-replaced/);
  for(const witness of [[],['__proto__'],['constructor'],['@items'],Array(17).fill('a')]){
    assert.throws(()=>install({...spec,witness}),/invalid-witness/);
  }
  w.before();
  active.push({get view(){throw Error('getter ran');}});
  assert.throws(()=>w.pick('opened'),/selector-accessor/);
});
