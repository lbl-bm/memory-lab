import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {graphOf,discover} from '../experiments/exit-discovery/graph.mjs';
import {changes,analyze,replay} from '../experiments/exit-discovery/review.mjs';
import {install,wrap} from '../experiments/exit-discovery/observe.mjs';

function sample(){
  const paths=[],frames=[];
  for(let round=1;round<=3;round++){
    const slot=round-1,trace=[];
    const push=(id,type,name,edge,field,definition)=>{
      if(trace.length)trace.at(-1).to.id=id;
      trace.push({id,type,name,to:edge?{type:edge,name:field}:undefined,definition});
    };
    for(let i=3;i>=round;i--){
      push(10*i,'closure','redraw','internal','context',{file:'list.js',line:51,column:7});
      push(10*i+1,'object','system / Context','context',i===round?'records':'earlier');
    }
    push(50+round,'object','Array','element','2');
    push(60+round,'object','Row','property','unique'+round);
    push(70+round,'object','Payload');
    paths.push({id:70+round,status:'observed-path',path:trace});
    for(const stage of ['before','open','returned'])frames.push({cycle:round,stage,
      entries:stage==='open'?[{path:['board','current'],id:round,slot,kind:'object'}]:[]});
  }
  return {paths,frames};
}

test('graph input discards labels and endpoints and finds interior siblings, independent of record order',()=>{
  const {paths}=sample(),graph=graphOf(paths);
  const reordered=paths.toReversed().map(p=>({...p,slot:42,id:1,label:'no',role:'peer'}));
  assert.deepEqual(graphOf(reordered),graph);
  const {chains}=replay(graph);
  assert.equal(chains.length,1);
  assert.deepEqual(chains[0].captures[0].samples.map(s=>s.id),[63,62,61]);
  assert.deepEqual(replay(graphOf([])).evidence,'insufficient');
});
test('two consecutive closure links are required, one binding, unrelated sites and weak edges cannot qualify',()=>{
  for(const mutate of [
    paths=>paths[0].path[3].to.type='weak',
    paths=>paths[0].path[4].definition.line=22,
    paths=>{paths[0].status='insufficient-evidence';},
    paths=>{paths[0].path[3].to.name='unrelated';}
  ]){
    const {paths}=sample();mutate(paths);
    assert.equal(discover(graphOf(paths)).length,0);
  }
});
test('cyclic and ambiguous closure references cannot establish history',()=>{
  const {paths}=sample();
  for(const id of [30,20]){
    const graph=graphOf(paths);
    graph.edges.push({from:id===30?11:31,to:id===30?30:10,type:'context',key:'back'});
    assert.deepEqual(discover(graph),[]);
  }
});
test('browser sampler does not invoke getters, keep strong references, or enroll the active peer',()=>{
  const realm={};
  runInNewContext('class Node{}; const stable={},box={}; Object.defineProperty(box,"unsafe",{get(){throw Error("getter")},enumerable:true});'+
    'globalThis.lab={services:()=>new Map([["collection",box],["peer",stable]])};globalThis.__mlRouteRefs=[];('+install+')();',realm);
  const prior=runInNewContext('__mlDiscovery("before",1)',realm);
  const opened=runInNewContext('box.value={};__mlDiscovery("open",1)',realm);
  assert.equal(prior.skipped,1);
  assert.equal(opened.entries.filter(e=>e.slot!==undefined).length,1);
  assert.equal(realm.__mlRouteRefs.length,1);
  assert(runInNewContext('__mlRouteRefs[0] instanceof WeakRef',realm));
  assert.throws(()=>wrap({subject(){}},[],3),/public scenario/);
});
test('only three distinct exits with matched and ordered callback witnesses become candidates',()=>{
  const {paths,frames}=sample();
  for(const p of paths){p.path.pop();delete p.path.at(-1).to;p.id=p.path.at(-1).id;}
  const result=analyze(frames,paths);
  assert.equal(result.candidates.length,1);
  assert.deepEqual(result.candidates[0].depths,[2,1,0]);
  assert.equal(analyze(frames,paths.toReversed()).candidates.length,0);
  frames[0].limited=true;
  assert.equal(analyze(frames,paths).candidates.length,0);
  assert.throws(()=>changes(frames.slice(0,-1),paths),/Incomplete/);
});
test('cache aliases and object reuse suppress even an otherwise consistent history',()=>{
  for(const stage of [0,2]){
    const {paths,frames}=sample();
    for(const p of paths){p.path.pop();delete p.path.at(-1).to;p.id=p.path.at(-1).id;}
    frames[stage].entries.push({path:['other'],id:1});
    const x=analyze(frames,paths);
    assert.equal(x.candidates.length,0);
    assert.equal(x.tracks[0].reason,stage===0?'reused-or-preexisting':'visible-elsewhere');
  }
});
test('liveness without identity-correlated history is explicitly inconclusive',()=>{
  const {paths,frames}=sample();
  assert.equal(analyze(frames,paths).tracks[0].reason,'persistence-only');
  assert.equal(analyze(frames,paths.map(()=>({status:'collected'}))).tracks[0].reason,'released');
});
