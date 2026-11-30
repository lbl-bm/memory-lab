import assert from 'node:assert/strict';
import test from 'node:test';
import { createOfflineLookups, offlineTemplate, stageReader } from '../src/offline-bound-path.mjs';
const desc=(id,type,name)=>({id,type,name});
const object=desc(11,'object','Object'),array=desc(12,'object','Array'),fn=desc(13,'closure','native_bind'),receiver=desc(14,'object','Receiver'),method=desc(15,'closure','update');
const edge=(source,target,type,nameOrIndex)=>({source,target,type,nameOrIndex});
const chain=[edge(object,array,'property','entries'),edge(array,fn,'element',0),edge(fn,receiver,'internal','bound_this')];
const template=edges=>offlineTemplate({declaredRootId:11,edges},[11]);
function fixture(slots) {
  const nodes=[object,array,fn,receiver,method], names=[], types=['object','closure'], kinds=['element','property','internal','weak','shortcut','hidden'];
  function label(s){if(!names.includes(s))names.push(s);return names.indexOf(s);}
  const flat=[], edges=[], starts=[];
  for(const v of nodes) {
    const out=slots.filter(e=>e.source.id===v.id);starts.push(edges.length);
    flat.push(types.indexOf(v.type),label(v.name),v.id,out.length);
    for(const e of out)edges.push(kinds.indexOf(e.type),typeof e.nameOrIndex==='string'?label(e.nameOrIndex):e.nameOrIndex,nodes.findIndex(n=>n.id===e.target.id)*4);
  }
  const heap={snapshot:{node_count:5,meta:{node_fields:['type','name','id','edge_count'],edge_fields:['type','name_or_index','to_node'],node_types:[types],edge_types:[kinds]}},nodes:flat,edges,strings:names};
  const lookups=createOfflineLookups([11]),table=lookups.allocate(heap);table.starts.set(starts);table.rootOffsets[0]=0;
  return (limit=99)=>{const ledger={used:0,limit,denied:0};const read=stageReader(heap,table,ledger);return {read,ledger};};
}
const slots=[...chain,edge(fn,method,'internal','bound_function')];
test('ordinary root, one membership and bound pair are necessary',()=>{
  assert.ok(template(chain));
  for(const type of ['weak','hidden','shortcut','internal','context'])assert.equal(template([{...chain[0],type},...chain.slice(1)]),null);
  for(const nameOrIndex of ['__proto__','get entries','constructor'])assert.equal(template([{...chain[0],nameOrIndex},...chain.slice(1)]),null);
  assert.equal(template([{...chain[0],source:{...object,type:'native'}},...chain.slice(1)]),null);
  assert.equal(template(chain.map((e,i)=>i===2?{...e,nameOrIndex:'context'}:e)),null);
});
test('stage checks the member, named slot, callable and bound receiver; moving indices is observable',()=>{
  const t=template(chain);
  const moved=slots.map((e,i)=>i===1?{...e,nameOrIndex:7}:e);
  assert.deepEqual(fixture(moved)().read(t),{observed:true,occupancy:1,memberIndex:7,boundFunction:15});
  for (const changed of [slots.slice(0,-1),[...slots,slots[0]],[...slots,slots[1]],[...slots,slots[3]],
    [edge(object,array,'property','get entries'),...slots],slots.map((e,i)=>i===2?{...e,type:'weak'}:e),
    slots.map((e,i)=>i===1?{...e,target:method}:e)]) assert.equal(fixture(changed)().read(t).observed,false);
});
test('exhaustion gives unknown, cached shared source slots are charged once and giant lookup is refused',()=>{
  const t=template(chain),small=fixture(slots)(3);
  assert.equal(small.read(t).observed,null);assert.equal(small.ledger.used,2);
  const enough=fixture(slots)(4);assert.ok(enough.read(t).observed);assert.ok(enough.read(t).observed);assert.equal(enough.ledger.used,4);
  assert.equal(createOfflineLookups([11]).allocate({snapshot:{node_count:3_000_000}}),null);
});
