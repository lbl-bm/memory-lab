import test from 'node:test';
import assert from 'node:assert/strict';
import {exits} from '../toolbox/retention.mjs';
import {limits,remaining,searchBranches} from '../toolbox/edge-search.mjs';
import {mechanism,summarize} from '../toolbox/mechanism.mjs';
import {repairReview} from '../toolbox/review.mjs';
import {gate,guide,routing} from '../experiments/conditional/review.mjs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {hash} from '../src/config.mjs';

const draft={decision:'fault',top:[{}],risk:{identity:'',paths:''}};
function graph(){
  const nodes=new Map(),roots=new Set([1]);
  let index=0;
  const add=(id,name,type='object')=>{
    const incoming=[];
    const node={id,name,type,incoming,forEachReferrer(fn){
      for(const e of incoming)if(fn(e)?.stop)break;
    }};
    nodes.set(id,node);
    return node;
  };
  const edge=(a,b,type,name)=>{
    const fromNode=nodes.get(a),toNode=nodes.get(b);
    toNode.incoming.push({edgeIndex:index,fromNode,toNode,type,name_or_index:name});
    return index++;
  };
  const heap={getNodeById:id=>nodes.get(id)};
  const path=ids=>ids.map((id,i)=>{
    const {name,type}=nodes.get(id),next=nodes.get(ids[i+1]);
    const e=next?.incoming.find(x=>x.fromNode.id===id);
    return {id,name,type,to:e&&{name:String(e.name_or_index),type:e.type,id:next.id,index:e.edgeIndex}};
  });
  add(1,'Window');add(2,'Array');add(3,'Card');edge(1,2,'property','jobs');
  function branch(n){
    const id=4+2*n;
    add(id,'render'+n,'closure');
    add(id+1,'system / Context');
    const entry=edge(2,id,'element',n);
    edge(id,id+1,'internal','context');
    edge(id+1,3,'context','card');
    return entry;
  }
  return {heap,path,add,edge,roots,branch,target:nodes.get(3)};
}
const observed=path=>({status:'observed-path',id:path.at(-1).id,path,registrations:[]});
function report(paths){
  return {facts:paths.map((p,i)=>({role:'retired',slot:i,phase:'return-'+(i+1),ended:true,alive:true})),
    heap:{paths},dom:[]};
}
test('parallel entries remain reachable even if they share holder, callback and label',()=>{
  const g=graph(),a=g.branch(0),b=g.edge(2,4,'element',0);
  const alt=remaining(g.target,g.roots,new Set([a]));
  assert.equal(alt.status,'found');
  assert.equal(alt.path[1].to.index,b);
  assert.equal(remaining(g.target,g.roots,new Set([a,b])).status,'none');
});
test('two sibling responsibilities survive the first cut, every later pass respects prior cuts',()=>{
  const g=graph();
  for(let i=0;i<3;i++)g.branch(i);
  g.edge(3,5,'property','cycle');
  const p=g.path([1,2,4,5,3]);
  const search=searchBranches(g.heap,g.roots,p,(path,i)=>summarize({path,registrations:[],writes:[]}));
  assert.deepEqual(search.alternatives.map(x=>x.edge.name),['1','2']);
  const result=repairReview(report([{...observed(p),search}]),{draft});
  assert.equal(result.status,'found');
  assert.equal(result.trigger,true);
  assert.equal(result.level,2);
  assert.equal(result.unexplained.length,2);
  assert(!JSON.stringify(result).includes('"path":'));
});
test('edge, vertex and depth limits are unknown, never exhausted-as-clean',()=>{
  const g=graph();g.branch(0);
  for(const [key,max] of [['edges',0],['nodes',1],['depth',2]]){
    assert.equal(remaining(g.target,g.roots,new Set(),{...limits,[key]:max}).status,'unknown');
  }
});
test('unclassified, synthetic shortcuts, weak and conditional links are outside the search',()=>{
  for(const [type,name] of [['internal','opaque'],['weak','edge'],['hidden','1'],['shortcut','hit'],
    ['internal','1 / part of key'],['other','edge']]){
    const g=graph();g.edge(1,3,type,name);
    assert.equal(remaining(g.target,g.roots,new Set()).status,'none');
  }
});
test('DOM can confirm a same-round identity without counting warm-up, peer or reconnected nodes',()=>{
  const g=graph();g.branch(0);g.add(9,'Detached <article>','native');g.edge(3,9,'property','panel');
  const r=report([observed(g.path([1,2,4,5,3]))]);
  r.heap.paths.push(observed(g.path([1,2,4,5,3,9])));
  const node={slot:1,detached:true,connected:false,alive:true};
  r.dom=[{phase:'return-1',slots:[node,{...node,slot:3,connected:true}]}];
  r.facts.push({role:'warmup',phase:'warmup'},{role:'companion',phase:'setup'});
  assert.equal(exits(r).length,2);
  assert.equal(exits(r)[1].link,'target-on-path');
  assert.equal(repairReview(r,{draft}).unexplained.length,0);
  r.dom[0].phase='return-2';
  assert.equal(exits(r)[1].link,undefined);
});
function history(length,cycle){
  let id=cycle*100;
  const path=[];
  function add(name,type,edge,key,line){
    path.push({id:id++,name,type,to:edge&&{id,type:edge,name:key},definition:line&&{file:'form.js',line,column:1}});
  }
  add('Store','object','property','notify');
  for(let j=0;j<length;j++){
    add('run','closure','internal','context',5);
    add('system / Context / scope @'+id,'object','context','dispatch');
    add('call','closure','internal','context',10);
    add('system / Context / scope @'+id,'object','context','earlier');
  }
  add('run','closure','internal','context',5);
  add('system / Context','object','context','value');
  add('Value','object');
  return observed(path);
}
test('a growing capture motif has one item and per-generation multiplicities, even without DOM',()=>{
  const r=report([8,6,4].map(history));
  const result=repairReview(r,{draft});
  assert.equal(result.explained.length,1);
  assert.deepEqual(result.explained[0].history.depths,[8,6,4]);
  assert(result.signals.includes('growing-history'));
  assert.equal(result.status,'unknown');
  assert.equal(result.extra.length,0);
  assert(!repairReview(report([4,4,4].map(history))).signals.includes('growing-history'));
  const list=history(8,0).path;
  for(const n of list)if(n.to?.type==='context')n.to.type='property';
  assert.equal(mechanism(list).history,undefined);
});
test('candidate lifetime is independent of draft certainty and intentional retention',()=>{
  const rows=report([8,6,4].map(history));
  rows.lifetime={target:'retain'};
  const check=repairReview(rows,{draft});
  assert.equal(check.trigger,false);
  assert.equal(check.status,'unknown');
  assert.equal(check.level,null);
  const extra=repairReview(rows,{draft:{risk:{paths:'other subscription'}}});
  assert.deepEqual(extra.extra,['paths']);
  assert.equal(extra.trigger,false);
  assert.equal(extra.level,2);
});
test('source and registration sites must stay distinct across mechanism groups',()=>{
  const r=report([3,3,3].map(history));
  r.probe={sites:{a:{file:'init.js',line:20},b:{file:'init.js',line:30}}};
  r.heap.paths.forEach((p,i)=>p.registrations.push({callback:p.path[1].id,site:i===2?'b':'a'}));
  const result=repairReview(r);
  assert.equal(result.explained.length,2);
  assert.deepEqual(result.explained.map(g=>g.registration.line),[20,30]);
  assert.equal(result.explained[0].definition.line,5);
});

test('unlabelled exit areas are leads even with no declared risks, never proof of a target path',t=>{
  const base=mkdtempSync(join(tmpdir(),'ml-hints-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const source='bus.listen(function render(){})';
  writeFileSync(join(base,'view.js'),source);
  const r=report([]);
  for(let i=0;i<3;i++){
    const g=graph();g.branch(i);
    const p=g.path([1,2,4+2*i,5+2*i,3]);
    p[2].name='render';
    p[3].to.id=p[4].id=100+i;
    p[2].definition={file:'view.js',line:1,column:12,sha256:hash(source)};
    Object.assign(p.at(-1),{type:'native',name:'Detached <aside id="x">'});
    r.heap.paths.push(observed(p));
    r.dom.push({phase:'return-'+(i+1),slots:[{slot:i,alive:true,detached:true,connected:false}]});
  }
  const check=repairReview(r,{draft,sourceRoot:base});
  assert.equal(check.status,'unknown');
  assert.deepEqual(check.signals,['area-residue']);
  assert.equal(check.unexplained.length,1);
  const [lead]=check.unexplained;
  assert.equal(lead.callHint.callee,'bus.listen');
  assert.equal(lead.registration,null);
  const rows=[{op:'lock',a:draft}];
  assert.equal(gate('C','verify',{},rows,100,'',12288,check),undefined);
  assert(gate('C','submit',{},rows,100,'{}',12288,check));
  assert.deepEqual(routing('C',draft,rows,check).signals,['area-residue']);
  assert.match(guide('C',draft,check),/bus\.listen/);
  writeFileSync(join(base,'view.js'),source+' ');
  assert.equal(repairReview(r,{sourceRoot:base}).unexplained[0].callHint,undefined);
  r.lifetime={dom:'retain'};
  assert.equal(repairReview(r).trigger,false);
});

test('a declared replacement is counted separately from a related object leaving the same view',()=>{
  const r=report([history(4,1)]);
  r.related=[{role:'retired',phase:'return-1',slot:1,alive:true,ended:true}];
  r.heap.paths.push(observed(r.heap.paths[0].path.slice(0,-2).map((n,i,a)=>i===a.length-1?{...n,to:undefined}:n)));
  assert.equal(exits(r)[1].link,'candidate-on-target-path');
  const check=repairReview(r,{draft});
  assert.equal(check.generations.related.alive,1);
  assert.equal(check.generations.target.alive,1);
  assert.equal(check.unexplained.length,0);
});
