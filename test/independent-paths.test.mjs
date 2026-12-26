import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as paths from '../experiments/holder-v2/paths.mjs';

// Evaluate exactly the function sent to the renderer, with a controllable clock.
const renderer=now=>Function('performance','return ('+paths.inspectPaths.toString()+')')({now});

// Replay the five rejected inputs recorded at 035d5b6 against small local graphs.
function rejected(file) {
  const report=JSON.parse(readFileSync(new URL('../experiments/ownership/'+file,import.meta.url),'utf8'));
  return report.studies[0].records.map(r=>r.evidence?.check)
    .filter(c=>c?.status==='unavailable'&&c.reason==='input or runtime failure')
    .map(c=>c.selection.paths);
}

test('both Select2 requests follow select2/utils as one own data key',()=>{
  const replay=rejected('w1-results.json');
  assert.equal(replay.length,2);
  const target={},element=[target],__cache={one:{element}};
  const require={_defined:{'select2/utils':{__cache}}};
  const $element=Object.create({select2:{amd:{require,requirejs:require}}});
  const anchors={fields:new Map([['via',{$element}]])};
  for(const [i,input] of replay.entries()){
    const claims=paths.planPaths(input);
    assert(claims.every(c=>!c.problem));
    const refs=[new WeakRef(i===0?element:target),new WeakRef($element)];
    const {rows}=paths.inspectPaths({anchors,claims,refs});
    assert.deepEqual(rows[0].matches,[{slot:0,positions:[0,0]}]);
    assert.equal(rows.length,input.length);
    assert.deepEqual(rows.map(r=>r.id),input.map((_,j)=>'p'+(j+1)));
  }
});

test('all three Fabric requests isolate constructor and still inspect the active collection',()=>{
  const replay=rejected('w2-results.json');
  assert.equal(replay.length,3);
  const target={},anchors={poster:{_objects:[target]}},refs=[new WeakRef(target)];
  for(const input of replay){
    const claims=paths.planPaths(input);
    assert.deepEqual(claims[0],{id:'p1',problem:'unsupported-field'});
    assert(claims.slice(1).every(c=>!c.problem));
    const {rows}=paths.inspectPaths({anchors,claims,refs});
    assert.deepEqual(rows[0],{id:'p1',problem:'unsupported-field',visits:0,matches:[]});
    const i=input.findIndex(p=>p.length===3&&p[1]==='_objects');
    assert.equal(rows[i].id,'p'+(i+1));
    assert.deepEqual(rows[i].matches,[{slot:0,positions:[0]}]);
  }
});

test('only batch cardinality rejects the whole plan, with no rejected fields copied out',()=>{
  for(const input of [undefined,null,{},[],Array(9).fill(['a','b'])])assert.throws(()=>paths.planPaths(input));
  const inputs=[null,[],['s'],['s',1],['s',...Array(17).fill('x')],['s','ok']];
  const claims=paths.planPaths(inputs);
  assert.deepEqual(claims.slice(0,-1),inputs.slice(0,-1).map((_,i)=>({id:'p'+(i+1),problem:'invalid-path'})));
  assert.deepEqual(claims.at(-1),{id:'p6',anchor:'s',path:['ok']});
  for(const field of ['__mlRouteRefs','__ml','__proto__','prototype','constructor',
    '@get:constructor','@get:__mlRef','@get:a/b','@items:0','@boundThis','@values()','@',
    'x\n','x\u0000','x x','a\\b','x'.repeat(97)]){
    const result=paths.planPaths([['s',field],[field,'x']]);
    assert.deepEqual(result,[{id:'p1',problem:'unsupported-field'},{id:'p2',problem:'unsupported-field'}]);
  }
});

test('a serializable traversal compares all slots for an object once, preserving the first position',()=>{
  const item={},second={},unrelated={};
  const anchors={a:[unrelated,item,second,item]};
  const claims=paths.planPaths([['a','@items']]);
  const refs=[item,second,item,item].map(x=>new WeakRef(x));
  const observed=renderer(()=>0)({anchors,claims,refs});
  assert.deepEqual(observed.rows[0],{id:'p1',problem:null,visits:5,matches:[
    {slot:0,positions:[1]},{slot:2,positions:[1]},{slot:3,positions:[1]},{slot:1,positions:[2]}
  ]});
  const facts=refs.map((_,slot)=>({slot,alive:true,ended:slot<3,role:slot<3?'retired':'companion'}));
  assert(paths.reconcile(observed,facts)[0].states.every(s=>s.status==='identity-match'));
});

test('neither input nor data accessors run, and a runtime error cannot erase another path',()=>{
  let reads=0;
  const getter={get(){reads++;throw Error('unexpected read');},enumerable:true};
  const malformed=Object.defineProperty(['s','x'],1,getter);
  const target={},array=Object.defineProperty([target,target],1,getter);
  const record=Object.defineProperty({ok:target},'a/b',getter);
  const broken=new Proxy({},{getOwnPropertyDescriptor(){throw Object.defineProperty({},'message',getter);}});
  const anchors={array,record,broken,privateRecord:{__mlRouteRefs:target}};
  const claims=paths.planPaths([malformed,['record','a/b'],['record','@props'],['array','@items'],
    ['broken','any'],['privateRecord','@props'],['record','ok']]);
  const {rows}=renderer(()=>0)({anchors,claims,refs:[new WeakRef(target)]});
  assert.equal(reads,0);
  assert.deepEqual(rows.map(r=>r.problem),['invalid-path','accessor','accessor','accessor','unreadable','unsupported-field',null]);
  assert(rows.slice(0,-1).every(r=>!r.matches.length));
  assert.deepEqual(rows.at(-1).matches,[{slot:0,positions:[]}]);
});

test('large paths share at most 10000 visits and 100 ms, leaving small paths a turn',()=>{
  const target={},anchors={s:{many:Array(4096).fill(target),one:target}},refs=[new WeakRef(target)];
  const big=['s','many','@items'],small=['s','one'];
  const inspect=renderer(()=>0);
  const one=inspect({anchors,claims:paths.planPaths([big]),refs});
  assert.deepEqual(one.rows,[{id:'p1',problem:'limit',visits:4096,matches:[]}]);
  const all=inspect({anchors,claims:paths.planPaths(Array(8).fill(big)),refs});
  assert(all.rows.every(r=>r.problem==='limit'&&r.visits===1250&&!r.matches.length));
  const claims=paths.planPaths([big,big,big,small]);
  let now=0;
  for(const check of [inspect,renderer(()=>now++)]){
    const {rows}=check({anchors,claims,refs});
    assert(rows.slice(0,-1).every(r=>r.problem==='limit'&&r.visits<=2500&&!r.matches.length));
    assert.deepEqual(rows.at(-1),{id:'p4',problem:null,visits:2,matches:[{slot:0,positions:[]}]});
  }
  assert(now<=100);
});
