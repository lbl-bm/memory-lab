import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectPaths,reconcile,freezePlan} from '../experiments/holder-v2/paths.mjs';
import {read,root} from '../toolbox/lib.mjs';
import {join} from 'node:path';

const subject={},peer={},other={},child={},otherChild={};
const refs=[subject,peer,other,child,otherChild].map(x=>new WeakRef(x));
const check=(anchors,...paths)=>inspectPaths({anchors,refs,claims:paths.map((path,i)=>({id:String(i),anchor:'service',path}))});

test('actual graph edges resolve independently even with multiple holders and lookalikes',()=>{
  const service={a:[{value:subject}],b:new Map([[peer,subject]]),c:new Set([peer]),d:{one:other}};
  const {rows}=check({service},['a','@items','value'],['b','@values'],['b','@keys'],['c','@set'],['d','@props']);
  assert.deepEqual(rows.map(x=>x.matches.map(m=>m.slot)),[[0],[0],[1],[1],[2]]);
  assert(rows.every(r=>r.problem===null));
  assert.equal(check({service},['a','@items','value']).rows[0].matches[0].positions[0],0);
});

test('unreadable branches, weak containers, cycles and truncation cannot support absence',()=>{
  let reads=0;
  const service={weak:new WeakMap([[peer,subject]]),mixed:[{value:subject},{get value(){reads++;return other;}}],
    big:Array(4097).fill(subject)};
  service.cycle=service;
  const {rows}=check({service},['weak','@values'],['mixed','@items','value'],['cycle'],['big','@items'],['missing']);
  assert.equal(reads,0);
  assert(rows.every(x=>x.problem && !x.matches.length));
  assert.equal(check({},['missing']).rows[0].problem,'missing-field');
});
test('an inherited data path needs an explicit base step',()=>{
  class Origin {static stored=subject;}
  class Consumer extends Origin {}
  const result=check({service:Consumer},['stored'],['@base','stored']);
  assert.equal(result.rows[0].problem,'missing-field');
  assert.equal(result.rows[1].matches[0].slot,0);
});
test('a selected Map key and bound receivers need exact object identity and CDP',()=>{
  const service={table:new Map([['on',new Set([subject])],['off',new Set([peer])]]),
    hook:(function(){}).bind(subject)};
  const {rows}=check({service},['table','@get:on','@set'],['table','@get:off','@set'],
    ['table','@get:missing','@set'],['hook','@boundThis']);
  assert.deepEqual(rows.map(x=>x.matches.map(m=>m.slot)),[[0],[1],[],[]]);
  assert.equal(rows[3].problem,'unsupported');
  const terminal=inspectPaths({anchors:{service},claims:[{id:'a',anchor:'service',path:['hook','@boundThis']}],refs,collect:true});
  assert.equal(terminal.pending[0].fn,service.hook);
  assert.equal(terminal.report.rows[0].matches.length,0);
  assert(!JSON.stringify(terminal.report).includes('hook'));
});
test('one terminal check distinguishes peer, retired, unknown and released identities',()=>{
  const obs=check({service:{list:[subject,peer]}},['list','@items'],['unknown']);
  const facts=[0,1,2,3].map(slot=>({slot,role:slot===1?'companion':'retired',ended:slot!==1,alive:slot!==3}));
  obs.alive[3]=false;
  const states=reconcile(obs,facts).map(x=>x.states.map(s=>s.status));
  assert.deepEqual(states[0],['identity-match','not-in-path','collected','identity-match']);
  assert.deepEqual(states[1],['inconclusive','inconclusive','collected','inconclusive']);
  obs.alive[0]=false;
  assert.equal(reconcile(obs,facts)[0].states[0].status,'observation-mismatch');
  assert.throws(()=>reconcile(obs,facts.slice(1)));
});
test('source hypotheses bind old files, never imply write execution or permit access to harness slots',()=>{
  const plan=read(join(root,'experiments/holder-v2/tabulator.json'));
  for(const c of plan.claims)c.source={file:'toolbox/run.mjs',line:1};
  const frozen=freezePlan(plan,root);
  assert.equal(frozen[0].source.kind,'source-hypothesis');
  assert.match(frozen[0].source.sha256,/^[a-f0-9]{64}$/);
  plan.claims[0].path=['__mlRouteRefs'];
  assert.throws(()=>freezePlan(plan,root));
  plan.claims[0].path=['one'];
  plan.claims[0].source.file='../outside.js';
  assert.throws(()=>freezePlan(plan,root));
});
