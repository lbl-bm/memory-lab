import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {installExitObserver} from '../toolbox/exit-observer.mjs';
import {discoverExits} from '../toolbox/discovery.mjs';

function sample(){
  const realm={},evaluate=code=>runInNewContext(code,realm);
  evaluate(`class Node {}
    globalThis.__mlRouteRefs=[];
    let calls=0;
    const table={get secret(){calls++;throw Error('getter');}},pool=[];
    const queue=globalThis.shared=[];
    globalThis.lab={services:()=>new Map([['random',table],['pool',pool]])};
    (${installExitObserver})();`);
  const frames=[];
  const mark=(s,n)=>frames.push(JSON.parse(JSON.stringify(evaluate('__mlExitSample("'+s+'",'+n+')'))));
  for(let i=0;i<=3;i++){
    mark('before',i);
    evaluate('table.current={}');
    mark('open',i);
    evaluate('queue.push(table.current);table.current=null');
    mark('returned',i);
  }
  mark('followup',3);
  assert.equal(evaluate('calls'),0);
  assert.equal(evaluate('__mlRouteRefs.length'),3);
  assert(evaluate('__mlRouteRefs.every(r=>r instanceof WeakRef)'));
  return {frames,paths:[1,2,3].map(n=>({id:100+n,status:'observed-path',path:[
    {id:1,type:'object',name:'Window [JSGlobalObject]',to:{id:2,type:'property',name:'anything'}},
    {id:2,type:'object',name:'Array',to:{id:100+n,type:'element',name:String(n)}},
    {id:100+n,type:'object',name:'Example'}
  ]}))};
}
function native(){
  const s=sample();
  s.paths.forEach(({id,path},i)=>{
    path.splice(0,2,{id:5,type:'native',name:'EventListener',to:{id:10+i,type:'element',name:String(i)}},
      {id:10+i,type:'closure',name:'',to:{id:20+i,type:'internal',name:'context'},definition:{file:'a.js',line:5,column:7}},
      {id:20+i,type:'object',name:'system / Context',to:{id,type:'context',name:'owner'}});
  });
  return s;
}
test('automatic exits require three separate observations and an independent structure',()=>{
  const {frames,paths}=sample();
  const d=discoverExits(frames,paths);
  assert.equal(d.candidates.length,1);
  assert.deepEqual(d.candidates[0].array.indices,[1,2,3]);
  assert.equal(d.candidates[0].array.append,'observed');
  assert.equal(d.candidates[0].grade,'candidate');
  assert.throws(()=>discoverExits(frames.slice(1),paths),/timeline/);
  for(const f of frames)for(const e of f.entries)e.path=e.path.map(k=>'renamed-'+k);
  assert.equal(discoverExits(frames,paths).candidates.length,1);
  for(const f of frames){delete f.arrays;delete f.untracked;}
  assert.equal(discoverExits(frames,paths).candidates[0].array.append,'unobserved');
});
test('private, recycled, truncated, ambiguous, weak and missing paths do not support an array claim',()=>{
  for(const mutate of [
    s=>{s.paths[0].path[0].type='closure';s.paths[0].path[0].name='keep';},
    s=>s.paths[1].path[1].to.name='1',
    s=>s.frames[4].limited=true,
    s=>s.frames[8].arrayLimit=true,
    s=>s.frames[5].arrays[0].matches=[],
    s=>s.frames.at(-1).entries.push({...s.frames[4].entries.find(e=>e.slot===0),path:['other']}),
    s=>s.paths[1].status='collected',
    s=>s.paths[1].path[0].to.type='weak',
    s=>s.paths[1].path[0].to.name='ephemeron',
    s=>s.paths[2].path[1].to.id=998
  ]){
    const s=sample();mutate(s);
    assert.equal(discoverExits(s.frames,s.paths).candidates.length,0,String(mutate));
  }
});
test('distinct native callback instances require shared capture and definition, no target name or DOM clues',()=>{
  const {frames,paths}=native();
  assert.equal(discoverExits(frames,paths).candidates[0].evidence,'identity-and-native-callback');
  for(const mutate of [
    p=>p[1].definition.line=6,
    p=>p[1].definition=undefined,
    p=>p[2].to.name='another',
    p=>{p[0].to.id=11;p[1].id=11;},
    p=>p[1].to.type='weak'
  ]){
    const other=structuredClone(paths);
    mutate(other[0].path);
    assert.equal(discoverExits(frames,other).candidates.length,0);
  }
});
test('a missing service catalog is an explicit measurement gap',()=>{
  const realm={};
  const f=runInNewContext('('+installExitObserver+')();__mlExitSample("before",0)',realm);
  assert.equal(f.unavailable,true);
});
