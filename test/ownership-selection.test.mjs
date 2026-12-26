import test from 'node:test';
import assert from 'node:assert/strict';
import {install} from '../experiments/operation-identity/observe.mjs';
import {join} from 'node:path';
import {digest,read,root} from '../toolbox/lib.mjs';

const spec={
  opened:['ui','active','@items'],peer:['ui','active','@items'],
  witness:['view','data'],where:{kind:'preview'},
  peerWitness:['view','data'],peerWhere:{kind:'resident'}
};

test('standalone CLI replays known selections without changing their observed lifetimes',()=>{
  const {samples}=read(join(root,'experiments/ownership/cli-smoke.json'));
  assert.equal(new Set(samples.map(s=>s.sha)).size,4);
  for(const r of samples){
    const folder=r.q==='w0'?'ownership':'operation-identity';
    const prior=read(join(root,'experiments',folder,r.q+'-results.json'));
    const [q]=prior.studies;
    const recorded=q.records.find(t=>t.alias===r.alias).evidence[r.mode];
    assert.equal(r.script,q.controls.old.script);
    assert.equal(r.chrome,prior.budget.chrome);
    assert(r.cleanup&&r.peer==='checked'&&r.reopen==='checked');
    assert.deepEqual(r.alive,[true,true,true]);
    assert.deepEqual(r.operation,recorded.operation);
    assert.deepEqual(r.paths,recorded.paths);
    assert.deepEqual(r.checks,recorded.states);
  }
});

test('tab switching keeps the same owner in both Chrome controls',()=>{
  const dir=join(root,'experiments/ownership');
  const {rows,script,sources}=read(join(dir,'switch-results.json'));
  assert.equal(script,digest(join(dir,'switch-control.mjs')));
  assert.deepEqual(sources,['../operation-identity/n1-results.json','w0-results.json'].map(file=>
    read(join(dir,file)).studies[0].records.find(s=>s.round===1&&s.arm==='C').alias));
  assert.deepEqual(rows.map(r=>r.side),['old','fixed']);
  for(const row of rows){
    assert.equal(row.visits.length,4);
    assert.deepEqual(row.afterFullClose,Array(3).fill(row.side==='old'));
    assert(row.peer==='checked'&&row.reopen==='checked');
    for(const {previous,current} of row.visits){
      assert(!previous.sameAsStillActive&&previous.exit==='left-scope');
      assert(current.sameAsStillActive&&current.exit==='still-in-scope');
    }
  }
});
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
