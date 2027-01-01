import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {digest,root} from '../toolbox/lib.mjs';
import {registrationSites} from '../toolbox/registration-sites.mjs';
import {responsibility} from '../toolbox/responsibility.mjs';
import {nativePrefix} from '../toolbox/native-prefix.mjs';
import {repairReview} from '../toolbox/review.mjs';

const base=join(root,'experiments/exit-regression/control/app');
const file='demo.js',target=join(base,file),sha256=digest(target);
const lines=readFileSync(target,'utf8').split('\n');
function site(mark){
  const i=lines.findIndex(line=>line.includes(mark));
  return {file,line:i+1,column:lines[i].indexOf('()=>')+1,sha256};
}
const input=site('this.handle='),output=site('this.view.subscribe(');
test('a class member is linked to a unique matching registration and removal, not a wrapper function definition',()=>{
  const lookup=registrationSites(base),hint=lookup(input,'wheel');
  assert.equal(hint.registration.callee,'on');
  assert.equal(hint.registration.method,'mount');
  assert.equal(hint.cleanup.method,'dispose');
  assert.equal(hint.cleanup.callee,'off');
  assert.equal(lookup(input,'unrelated').registration,null);
  assert.equal(lookup({...input,sha256:'x'},'wheel'),undefined);
  assert.equal(lookup({...input,file:'../other.js'},'wheel'),undefined);
  assert.equal(lookup(output,'change').registration.callee,'subscribe');
});
function sample(){
  const path=[];
  function add(name,type,edge,field,definition){
    const id=path.length+1;
    path.push({id,name,type,to:edge?{id:id+1,type:edge,name:field}:undefined,definition});
  }
  add('Window','native','element','2');
  add('HTMLDocument','native','element','7');
  add('V8EventListener','native','element','1');
  add('relay','closure','internal','context');
  add('system / Context','object','context','fn');
  add('','closure','internal','context',input);
  add('system / Context','object','context','this');
  add('Gesture','object','property','owner');
  add('View','object','property','events');
  add('Object','object','property','change');
  add('Object','object','property','fn');
  add('','closure','internal','context',output);
  add('system / Context','object','context','this');
  add('Page','object');
  const ledger={rows:[{callback:4,event:'wheel',target:'document',capture:false}]};
  return {path,ledger};
}
test('names the captured owner and downstream emitter, an ambiguous listener is not assigned an event',()=>{
  const {path,ledger}=sample(),lookup=registrationSites(base);
  const owners=responsibility(path,ledger,lookup);
  assert.deepEqual(owners.actors.map(a=>[a.owner,a.event]),[['Gesture','wheel'],['View','change']]);
  assert.equal(owners.actors[0].callback.line,input.line);
  ledger.rows.push({...ledger.rows[0],event:'keydown'});
  assert.equal(responsibility(path,ledger,lookup).listener,null);
  path[5].to.type='weak';
  assert.equal(responsibility(path,ledger,lookup),undefined);
});
test('a declared residual is actionable without claiming an observed cleanup',()=>{
  const {path,ledger}=sample(),detail=responsibility(path,ledger,registrationSites(base));
  const row={status:'observed-path',id:path.at(-1).id,path,responsibility:detail};
  const report={facts:[{role:'retired',phase:'return-1',alive:true,ended:true,slot:0}],dom:[],heap:{paths:[row]}};
  const result=repairReview(report,{after:true});
  assert.equal(result.explained.length,0);
  assert.equal(result.unexplained[0].kind,'residual');
  assert.match(result.message,/wheel.*Gesture.*View.*change.*Page/);
  report.lifetime={target:'retain'};
  assert.equal(repairReview(report,{after:true}).trigger,false);
});
test('a conditional route stays rejected without a fully strong native prefix and an exact registered callback',()=>{
  const {path,ledger}=sample();
  const map=new Map(path.map(n=>[n.id,{...n,referrers:[]}]));
  for(const n of path.slice(0,3))map.get(n.to.id).referrers.push({fromNode:map.get(n.id),type:'element',name:n.to.name});
  const heap={getNodeById:id=>map.get(id)};
  const row={id:path.at(-1).id,complete:true,conditional:true,path:[
    {id:75,to:{id:4,name:'ephemeron',type:'internal'}},...path.slice(3)]};
  const fix=(ids=ledger.rows)=>nativePrefix(row,heap,new Set([1]),ids,(e,n)=>({id:n.id,name:e.name,type:e.type}));
  assert.equal(fix().nativeReplacement.conditional,true);
  assert.deepEqual(fix().path.map(n=>n.id),path.map(n=>n.id));
  assert.equal(fix([]),undefined);
  assert.equal(fix([{callback:4,target:'window'}]),undefined);
  map.get(3).referrers[0].type='weak';
  assert.equal(fix(),undefined);
});
