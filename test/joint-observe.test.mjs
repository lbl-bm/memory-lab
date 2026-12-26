import test from 'node:test';
import assert from 'node:assert/strict';
import {install as browser} from '../toolbox/browser.mjs';
import {install} from '../experiments/operation-identity/observe.mjs';
import {pair} from '../experiments/joint/observe.mjs';

function setup(t,keys,link=['child']){
  const rows={peer:{child:{}}};
  globalThis.lab={services:()=>new Map([['rows',rows]])};
  browser(false);
  globalThis.__mlPair=keys.map(path=>{
    install({opened:['rows','open',...path],peer:['rows','peer',...path],also:true});
    return globalThis.__mlOperation;
  });
  pair(link);
  t.after(()=>{for(const k of ['lab','__mlSession','__mlOperation','__mlPair','__mlRouteRefs'])delete globalThis[k];});
  const op=globalThis.__mlOperation;
  op.pick('companion');
  function cycle(v){
    op.before();
    rows.open=v;
    op.pick('retired');
    delete rows.open;
    op.after();
    op.pick('check');
  }
  return {rows,cycle,finish:()=>[globalThis.__mlSession.finish(),op.finish()]};
}

test('two members share phase and slots, and a replaced link is not proof',t=>{
  const {cycle,finish}=setup(t,[[],['child']]);
  const v={child:{}};
  cycle(v);
  v.child={};
  const [census,{links,members}]=finish();
  assert.equal(census.alive.length,4);
  assert.deepEqual(links.map(x=>x.final),['identity-match','mismatch']);
  assert.equal(links[1].opened,'identity-match');
  assert(members.every(m=>m.operation[0].exit==='left-scope'));
  assert(globalThis.__mlRouteRefs.every(r=>r instanceof WeakRef));
});

test('secondary selection survives a primary failure, without an inferred relationship',t=>{
  const {cycle,finish}=setup(t,[['child'],[]]);
  cycle({child:{}});
  cycle({});
  const [census,{links,members}]=finish();
  assert.deepEqual(census.facts,[]);
  assert.equal(census.related.length,3);
  assert.equal(members[0].reason,'missing-subject');
  assert.equal(members[1].operation.length,2);
  assert.equal(links.at(-1).final,'unavailable');
});

test('a duplicate declaration cannot count the same instance twice',t=>{
  const {cycle,finish}=setup(t,[[],[]]);
  cycle({});
  const [census,{members}]=finish();
  assert.equal(census.facts.length,2);
  assert.equal(census.related.length,0);
  assert.equal(members[1].reason,'reused-subject');
});

test('joint link does not invoke an accessor',t=>{
  const {cycle,finish}=setup(t,[[],['child']],['computed']);
  let calls=0;
  cycle({child:{},get computed(){calls++;return this.child;}});
  const [,result]=finish();
  assert.equal(result.links[1].opened,'unavailable');
  assert.equal(calls,0);
});
